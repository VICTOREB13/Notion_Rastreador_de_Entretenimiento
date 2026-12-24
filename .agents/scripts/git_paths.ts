import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const REQUIRED_LIVING_DOCS = [
  "artifacts/project_overview.md",
  "artifacts/architecture/architecture.md",
  "artifacts/CHANGELOG.md",
] as const;

const DEFAULT_BASE_CANDIDATES = ["origin/main", "main", "HEAD~1"];

export interface CliOptions {
  changed: boolean;
  base?: string;
  verbose: boolean;
  help: boolean;
}

export interface CliDeps {
  cwd: string;
  log: (line: string) => void;
  git?: (args: string[]) => string | null;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { changed: false, verbose: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--changed") options.changed = true;
    else if (arg === "--base") {
      const value = argv[i + 1];
      if (value && !value.startsWith("-")) {
        options.base = value;
        i++;
      }
    } else if (arg === "--verbose") options.verbose = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
  }
  return options;
}

export function toPosixPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\.\//, "");
}

/** Decodes git C-quoted paths (`"artifacts/dise\303\261o.md"`) including octal UTF-8 bytes. */
export function cUnquote(raw: string): string {
  if (!(raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"'))) return raw;
  const inner = raw.slice(1, -1);
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch !== "\\") {
      const code = inner.codePointAt(i) ?? 0;
      if (code > 0x7f) {
        const encoded = encoder.encode(String.fromCodePoint(code));
        for (const b of encoded) bytes.push(b);
        if (code > 0xffff) i++;
      } else {
        bytes.push(code);
      }
      continue;
    }
    i++;
    if (i >= inner.length) {
      bytes.push(0x5c);
      break;
    }
    const esc = inner[i];
    if (/[0-7]/.test(esc)) {
      let oct = esc;
      for (let k = 0; k < 2 && i + 1 < inner.length && /[0-7]/.test(inner[i + 1]); k++) {
        i++;
        oct += inner[i];
      }
      bytes.push(parseInt(oct, 8) & 0xff);
      continue;
    }
    switch (esc) {
      case "n":
        bytes.push(10);
        break;
      case "t":
        bytes.push(9);
        break;
      case "r":
        bytes.push(13);
        break;
      case "b":
        bytes.push(8);
        break;
      case "f":
        bytes.push(12);
        break;
      case "v":
        bytes.push(11);
        break;
      case "a":
        bytes.push(7);
        break;
      default:
        bytes.push(esc.charCodeAt(0));
        break;
    }
  }
  return new TextDecoder("utf-8").decode(Uint8Array.from(bytes));
}

export function normalizeDiffPaths(raw: string | null): string[] {
  if (!raw) return [];
  const entries = raw.includes("\0") ? raw.split("\0") : raw.split(/\r?\n/);
  const paths: string[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    const normalized = toPosixPath(cUnquote(entry));
    if (normalized) paths.push(normalized);
  }
  return paths;
}

function parseStatusRecord(record: string): { status: string; path: string } | null {
  if (record.length < 4 || record[2] !== " ") return null;
  return { status: record.slice(0, 2), path: record.slice(3) };
}

export function normalizeStatusPaths(raw: string | null): string[] {
  if (!raw) return [];
  const paths: string[] = [];
  if (raw.includes("\0")) {
    const tokens = raw.split("\0");
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token) continue;
      const record = parseStatusRecord(token);
      if (!record) continue;
      if (record.status.includes("R") || record.status.includes("C")) i++;
      const normalized = toPosixPath(cUnquote(record.path));
      if (normalized) paths.push(normalized);
    }
    return paths;
  }
  for (const line of raw.split(/\r?\n/)) {
    if (line.length < 4) continue;
    const record = parseStatusRecord(line);
    if (!record) continue;
    let body = record.path;
    if (body.includes(" -> ")) body = body.split(" -> ").pop()!.trim();
    const normalized = toPosixPath(cUnquote(body));
    if (normalized) paths.push(normalized);
  }
  return paths;
}

function walkMarkdown(dir: string, relPrefix: string, found: Set<string>): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = `${relPrefix}/${entry.name}`;
    if (entry.isDirectory()) walkMarkdown(join(dir, entry.name), rel, found);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) found.add(rel);
  }
}

export function collectMarkdownArtifacts(cwd: string): string[] {
  const found = new Set<string>(REQUIRED_LIVING_DOCS);
  walkMarkdown(join(cwd, "artifacts"), "artifacts", found);
  return Array.from(found).sort();
}

export function selectChangedArtifacts(paths: string[], cwd: string): string[] {
  const unique = new Set<string>();
  for (const rawPath of paths) {
    const normalized = toPosixPath(cUnquote(rawPath));
    if (!normalized.startsWith("artifacts/")) continue;
    if (normalized.endsWith("/")) {
      walkMarkdown(join(cwd, normalized), normalized.replace(/\/+$/, ""), unique);
      continue;
    }
    if (!normalized.toLowerCase().endsWith(".md")) continue;
    if (!existsSync(join(cwd, normalized))) continue;
    unique.add(normalized);
  }
  return Array.from(unique).sort();
}

export function defaultGit(cwd: string): (args: string[]) => string | null {
  return (args: string[]) => {
    const proc = Bun.spawnSync(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
    if (proc.exitCode !== 0) return null;
    return proc.stdout.toString();
  };
}

export function resolveBaseRef(git: (args: string[]) => string | null, explicit?: string): string | null {
  if (explicit) return explicit;
  for (const candidate of DEFAULT_BASE_CANDIDATES) {
    const resolved = git(["rev-parse", "--verify", "--quiet", candidate]);
    if (resolved && resolved.trim().length > 0) return candidate;
  }
  return null;
}
