import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

export interface ContractEndpoint {
  method: string;
  path: string;
  canonical: string;
  raw: string;
  source?: string;
  line?: number;
}

const METHODS = "GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD";

// Matches:
// - **GET /api/resource** / - **GET** `/api/resource`
// - `GET /api/resource`
// ### GET /api/resource
// # @spec-contract GET /api/resource
// <!-- @spec-contract GET /api/resource -->
// | GET | /api/resource |
export const HTTP_CONTRACT_REGEX = new RegExp(
  [
    `^-\\s*\\*\\*(${METHODS})(?:\\*\\*\\s*\`|\\s+)([^*\`]+)(?:\\*\\*|\`\\*\\*|\`)`,
    `^-\\s*\`\\s*(${METHODS})\\s+([^\`]+)\``,
    `^###?\\s+(${METHODS})\\s+(\\S+)`,
    `(?:#|\\/\\/|<!--)\\s*@spec-contract\\s+(${METHODS})\\s+(\\S+)`,
    `\\|\\s*(${METHODS})\\s*\\|\\s*([^|]+)\\s*\\|`,
  ].join("|"),
  "i",
);

export function normalizePath(rawPath: string): string {
  let p = rawPath
    .trim()
    .replace(/^[`'"]+|[`'"]+$/g, "")
    .trim()
    .split("?")[0]
    .split("#")[0];
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\{[^{}]+\}/g, "{param}");
  p = p.replace(/<[^<>]+>/g, "{param}");
  p = p.replace(/\[{1,2}[^[\]]+\]{1,2}/g, "{param}");
  p = p.replace(/:[a-zA-Z0-9_]+(?:\([^)]+\))?\??/g, "{param}");
  p = p.replace(/\/+/g, "/");
  if (p.length > 1 && p.endsWith("/")) {
    p = p.slice(0, -1);
  }
  return p.toLowerCase();
}

export function toCanonicalKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${normalizePath(path)}`;
}

export function matchContractLine(rawLine: string): { method: string; rawPath: string } | null {
  const match = rawLine.trim().match(HTTP_CONTRACT_REGEX);
  if (!match) return null;
  const method = (match[1] || match[3] || match[5] || match[7] || match[9]).toUpperCase();
  const rawPath = (match[2] || match[4] || match[6] || match[8] || match[10])
    .trim()
    .replace(/-->\s*$/, "")
    .trim()
    .replace(/^[`'"]+|[`'"]+$/g, "")
    .trim();
  if (!rawPath) return null;
  return { method, rawPath };
}

function scansSiblingApi(specPath: string): boolean {
  const base = basename(specPath).toLowerCase();
  const parent = basename(dirname(specPath)).toLowerCase();
  return base === "api_spec.md" || parent === "api";
}

export function collectSpecFiles(specPath: string): string[] {
  const files: string[] = [];
  const seen = new Set<string>();

  const pushFile = (f: string) => {
    if (!seen.has(f) && existsSync(f) && statSync(f).isFile()) {
      seen.add(f);
      files.push(f);
    }
  };

  if (existsSync(specPath)) {
    if (statSync(specPath).isDirectory()) {
      for (const name of readdirSync(specPath).sort()) {
        if (name.endsWith(".md")) pushFile(join(specPath, name));
      }
      return files;
    }
    pushFile(specPath);
  }

  if (!scansSiblingApi(specPath)) return files;

  const apiDir = join(dirname(specPath), "api");
  if (existsSync(apiDir) && statSync(apiDir).isDirectory()) {
    for (const name of readdirSync(apiDir).sort()) {
      if (name.endsWith(".md")) pushFile(join(apiDir, name));
    }
  }

  return files;
}

interface FenceState {
  char: string;
  len: number;
}

function fenceOpen(line: string): FenceState | null {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!match) return null;
  if (match[1][0] === "`" && match[2].includes("`")) return null;
  return { char: match[1][0], len: match[1].length };
}

function fenceClose(line: string, fence: FenceState): boolean {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  return Boolean(match && match[1][0] === fence.char && match[1].length >= fence.len);
}

function segmentMatch(text: string, segment: string): boolean {
  const escaped = segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|/)${escaped}(?:/|\\.|$|\\?)`, "i").test(text);
}

function matchesSlice(file: string, canonical: string, rawPath: string, slice: string): boolean {
  const normalizedFile = file.replace(/\\/g, "/");
  const canonicalPath = canonical.replace(/^\S+\s+/, "");
  const rawClean = rawPath.split(/[?#]/)[0];
  return segmentMatch(normalizedFile, slice) || segmentMatch(canonicalPath, slice) || segmentMatch(rawClean, slice);
}

export function parseSpecContracts(specFilePath: string, sliceFilter?: string): ContractEndpoint[] {
  const specFiles = collectSpecFiles(specFilePath);
  if (specFiles.length === 0) {
    return [];
  }
  const baseDir =
    existsSync(specFilePath) && statSync(specFilePath).isDirectory() ? specFilePath : dirname(specFilePath);

  const endpoints: ContractEndpoint[] = [];
  const seen = new Set<string>();

  for (const file of specFiles) {
    const relativeFile = relative(baseDir, file).replace(/\\/g, "/");
    const lines = readFileSync(file, "utf-8").split("\n");
    let openFence: FenceState | null = null;
    for (let i = 0; i < lines.length; i++) {
      if (openFence) {
        if (fenceClose(lines[i], openFence)) openFence = null;
        continue;
      }
      const opened = fenceOpen(lines[i]);
      if (opened) {
        openFence = opened;
        continue;
      }
      const parsed = matchContractLine(lines[i]);
      if (!parsed) continue;
      const { method, rawPath } = parsed;
      const canonical = toCanonicalKey(method, rawPath);

      if (sliceFilter && !matchesSlice(relativeFile, canonical, rawPath, sliceFilter)) {
        continue;
      }

      if (!seen.has(canonical)) {
        seen.add(canonical);
        endpoints.push({
          method,
          path: normalizePath(rawPath),
          canonical,
          raw: `${method} ${rawPath}`,
          source: file,
          line: i + 1,
        });
      }
    }
  }

  return endpoints;
}
