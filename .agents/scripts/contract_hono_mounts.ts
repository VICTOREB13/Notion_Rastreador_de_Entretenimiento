import { dirname, resolve } from "node:path";
import { isInsideSpan, maskComments, stringSpans } from "./code_scan";

const NODE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];

function skipQuoted(code: string, start: number): number {
  const quote = code[start];
  let i = start + 1;
  while (i < code.length) {
    if (code[i] === "\\") {
      i += 2;
      continue;
    }
    if (code[i] === quote) return i + 1;
    i++;
  }
  return code.length;
}

function callEnd(code: string, openParen: number): number {
  let depth = 1;
  let i = openParen + 1;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipQuoted(code, i);
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) return i;
    i++;
  }
  return code.length - 1;
}

function firstStringArg(code: string, openParen: number, close: number): string | null {
  let i = openParen + 1;
  while (i < close && /\s/.test(code[i])) i++;
  const quote = code[i];
  if (quote !== '"' && quote !== "'" && quote !== "`") return null;
  const end = skipQuoted(code, i);
  const raw = code.slice(i + 1, end - 1);
  return raw.startsWith("/") ? raw : null;
}

function secondIdentArg(code: string, openParen: number, close: number): string | null {
  let depth = 0;
  let i = openParen + 1;
  while (i < close) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipQuoted(code, i);
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "," && depth === 0) {
      i++;
      break;
    }
    i++;
  }
  if (i >= close) return null;
  let end = i;
  while (end < close) {
    const ch = code[end];
    if (ch === '"' || ch === "'" || ch === "`") {
      end = skipQuoted(code, end);
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (ch === "," && depth === 0) break;
    end++;
  }
  const ident = code.slice(i, end).trim();
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(ident) ? ident : null;
}

export function joinMountPrefix(base: string, sub: string): string {
  const b = base.replace(/\/+$/, "");
  const s = sub.replace(/^\/+|\/+$/g, "");
  if (!b && !s) return "/";
  if (!b) return `/${s}`;
  if (!s) return b.startsWith("/") ? b : `/${b}`;
  return `${b.startsWith("/") ? b : `/${b}`}/${s}`;
}

function parseRelativeImports(code: string, spans: ReturnType<typeof stringSpans>): Map<string, string> {
  const imports = new Map<string, string>();
  const importRe = /\bimport\s+(?!type\b)([^;"'`]+?)\s+from\s+["'`]([^"'`]+)["'`]/g;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(code)) !== null) {
    if (isInsideSpan(m.index, spans)) continue;
    const clause = m[1].trim();
    const spec = m[2];
    if (!spec.startsWith("./") && !spec.startsWith("../")) continue;
    const namedMatch = clause.match(/\{([\s\S]*?)\}/);
    if (namedMatch) {
      for (const part of namedMatch[1].split(",")) {
        const trimmed = part.trim();
        if (!trimmed || /^type\s+/.test(trimmed)) continue;
        const alias = trimmed
          .split(/\s+as\s+/i)
          .pop()
          ?.trim();
        if (alias && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(alias)) imports.set(alias, spec);
      }
    }
    const defaultPart = clause
      .replace(/\{[\s\S]*?\}/, "")
      .replace(/,/g, "")
      .trim();
    if (defaultPart && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(defaultPart)) imports.set(defaultPart, spec);
  }
  return imports;
}

function pathKey(filePath: string): string {
  const norm = resolve(filePath).replace(/\\/g, "/");
  return process.platform === "win32" ? norm.toLowerCase() : norm;
}

function resolveNodeImport(fromFile: string, spec: string, knownFiles: Map<string, string>): string | null {
  const base = resolve(dirname(fromFile), spec);
  const candidates = [base];
  for (const ext of NODE_EXTENSIONS) {
    candidates.push(`${base}${ext}`, `${base}/index${ext}`);
  }
  for (const candidate of candidates) {
    const match = knownFiles.get(pathKey(candidate));
    if (match) return match;
  }
  return null;
}

export function scanHonoChains(
  code: string,
  spans: ReturnType<typeof stringSpans>,
  verbs: string,
  lineAt: (content: string, index: number) => number,
  onVerb: (method: string, path: string, line: number) => void,
  onRoute?: (mountPath: string, targetIdent: string) => void,
): void {
  const isCode = (index: number) => !isInsideSpan(index, spans);
  const verbRe = new RegExp(`^(?:${verbs})$`, "i");
  const honoRegex = /\bnew\s+Hono(?:\s*<[^>]*>)?\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = honoRegex.exec(code)) !== null) {
    if (!isCode(m.index)) continue;
    let basePath = "";
    let i = callEnd(code, m.index + m[0].length - 1) + 1;
    while (i < code.length) {
      while (i < code.length && /\s/.test(code[i])) i++;
      if (code[i] !== ".") break;
      i++;
      while (i < code.length && /\s/.test(code[i])) i++;
      const ident = code.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/)?.[0];
      if (!ident) break;
      i += ident.length;
      while (i < code.length && /\s/.test(code[i])) i++;
      if (code[i] !== "(") break;
      const close = callEnd(code, i);
      if (ident === "basePath") {
        const bp = firstStringArg(code, i, close);
        if (bp) basePath = joinMountPrefix(basePath, bp);
      } else if (ident === "route" && onRoute) {
        const mountPath = firstStringArg(code, i, close);
        const targetIdent = secondIdentArg(code, i, close);
        if (mountPath && targetIdent) onRoute(joinMountPrefix(basePath, mountPath), targetIdent);
      } else if (verbRe.test(ident)) {
        const path = firstStringArg(code, i, close);
        if (path) onVerb(ident, basePath ? joinMountPrefix(basePath, path) : path, lineAt(code, i));
      }
      i = close + 1;
    }
  }
}

export function resolveHonoMountPrefixes(nodeFiles: Map<string, string>, verbs: string): Map<string, string> {
  const byKey = new Map<string, string>();
  for (const filePath of nodeFiles.keys()) byKey.set(pathKey(filePath), filePath);
  const lineAt = (content: string, index: number) => content.slice(0, index).split("\n").length;

  const edges = new Map<string, Array<{ target: string; prefix: string }>>();
  for (const [filePath, content] of nodeFiles) {
    const code = maskComments(content);
    const spans = stringSpans(code);
    const imports = parseRelativeImports(code, spans);
    if (imports.size === 0) continue;
    const fileEdges: Array<{ target: string; prefix: string }> = [];
    scanHonoChains(
      code,
      spans,
      verbs,
      lineAt,
      () => {},
      (mountPath, targetIdent) => {
        const spec = imports.get(targetIdent);
        if (!spec) return;
        const resolved = resolveNodeImport(filePath, spec, byKey);
        if (resolved && resolved !== filePath) fileEdges.push({ target: resolved, prefix: mountPath });
      },
    );
    if (fileEdges.length > 0) edges.set(filePath, fileEdges);
  }

  const mountPrefixes = new Map<string, string>();
  const mountedTargets = new Set<string>();
  for (const fileEdges of edges.values()) {
    for (const edge of fileEdges) mountedTargets.add(edge.target);
  }

  const queue: Array<{ file: string; prefix: string }> = [];
  for (const file of edges.keys()) {
    if (!mountedTargets.has(file)) queue.push({ file, prefix: "" });
  }
  const visited = new Set<string>();
  while (queue.length > 0) {
    const current = queue.shift()!;
    const visitKey = `${pathKey(current.file)}::${current.prefix}`;
    if (visited.has(visitKey)) continue;
    visited.add(visitKey);
    for (const edge of edges.get(current.file) ?? []) {
      const fullPrefix = current.prefix ? joinMountPrefix(current.prefix, edge.prefix) : edge.prefix;
      if (!mountPrefixes.has(edge.target)) {
        mountPrefixes.set(edge.target, fullPrefix);
        queue.push({ file: edge.target, prefix: fullPrefix });
      }
    }
  }
  return mountPrefixes;
}
