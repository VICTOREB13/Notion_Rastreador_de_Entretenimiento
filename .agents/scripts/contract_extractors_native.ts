import { normalizePath, toCanonicalKey, type ContractEndpoint } from "./contract_spec";
import { isInsideSpan, maskComments, stringSpans } from "./code_scan";

const RUST_VERBS = "get|post|put|patch|delete|options|head";

function endpointFactory(filePath: string) {
  const endpoints: ContractEndpoint[] = [];
  const seen = new Set<string>();
  return {
    endpoints,
    push(method: string, rawPath: string, line?: number) {
      const canonical = toCanonicalKey(method, rawPath);
      if (seen.has(canonical)) return;
      seen.add(canonical);
      endpoints.push({
        method: method.toUpperCase(),
        path: normalizePath(rawPath),
        canonical,
        raw: `${method.toUpperCase()} ${rawPath}`,
        source: filePath,
        line,
      });
    },
  };
}

function lineAt(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

function joinPaths(base: string, path: string): string {
  return `${base}${path}`.replace(/\/+$/, "") || "/";
}

function skipGoLiteral(code: string, start: number): number {
  const quote = code[start];
  if (quote === "`") {
    const end = code.indexOf("`", start + 1);
    return end === -1 ? code.length : end + 1;
  }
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

function readBalancedBraces(code: string, startIdx: number): { body: string; end: number } {
  let depth = 1;
  let i = startIdx;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipGoLiteral(code, i);
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return { body: code.slice(startIdx, i), end: i };
    i++;
  }
  return { body: code.slice(startIdx), end: code.length };
}

export function extractEndpointsFromGo(filePath: string, content: string): ContractEndpoint[] {
  const factory = endpointFactory(filePath);
  const code = maskComments(content);
  const spans = stringSpans(code);
  const isCode = (index: number) => !isInsideSpan(index, spans);
  let match: RegExpExecArray | null;

  const groups = new Map<string, string>();
  const groupRegex =
    /([A-Za-z_][A-Za-z0-9_]*)\s*:?=\s*([A-Za-z_][A-Za-z0-9_]*)\s*\.Group\s*\(\s*["'`](\/[^"'`]*)["'`]/g;
  while ((match = groupRegex.exec(code)) !== null) {
    if (!isCode(match.index)) continue;
    groups.set(match[1], joinPaths(groups.get(match[2]) ?? "", match[3]));
  }

  const routeBlocks: Array<{ start: number; end: number; prefix: string }> = [];
  const chiRouteRegex = /\.Route\s*\(\s*["'`](\/[^"'`]*)["'`]/g;
  const verbRegex =
    /([A-Za-z_][A-Za-z0-9_.]*)\.(Get|Post|Put|Patch|Delete|Options|Head)\s*\(\s*["'`](\/[^"'`]*)["'`]/gi;
  while ((match = chiRouteRegex.exec(code)) !== null) {
    if (!isCode(match.index)) continue;
    const braceStart = code.indexOf("{", match.index + match[0].length);
    if (braceStart === -1) continue;
    const { body, end } = readBalancedBraces(code, braceStart + 1);
    routeBlocks.push({ start: match.index, end, prefix: match[1].replace(/\/+$/, "") });
    let v: RegExpExecArray | null;
    verbRegex.lastIndex = 0;
    while ((v = verbRegex.exec(body)) !== null) {
      if (!isCode(braceStart + 1 + v.index)) continue;
      factory.push(v[2], joinPaths(match[1].replace(/\/+$/, ""), v[3]), lineAt(code, braceStart + 1 + v.index));
    }
  }

  const inRouteBlock = (index: number) => routeBlocks.some((block) => index > block.start && index <= block.end);
  verbRegex.lastIndex = 0;
  while ((match = verbRegex.exec(code)) !== null) {
    if (!isCode(match.index) || inRouteBlock(match.index)) continue;
    factory.push(match[2], joinPaths(groups.get(match[1]) ?? "", match[3]), lineAt(code, match.index));
  }

  const handleVerbRegex =
    /(?:mux|http|router|r)\.(?:HandleFunc|Handle)\s*\(\s*["'`](GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s+(\/[^"'`\s]+)["'`]/gi;
  while ((match = handleVerbRegex.exec(code)) !== null) {
    if (isCode(match.index)) factory.push(match[1], match[2], lineAt(code, match.index));
  }

  const handlePathOnlyRegex = /(?:mux|http|router|r)\.(?:HandleFunc|Handle)\s*\(\s*["'`](\/[^"'`\s]*)["'`]/gi;
  while ((match = handlePathOnlyRegex.exec(code)) !== null) {
    if (isCode(match.index)) factory.push("GET", match[1], lineAt(code, match.index));
  }

  return factory.endpoints.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}

function readRustArgs(content: string, startIdx: number): string {
  let depth = 1;
  let i = startIdx;
  while (i < content.length) {
    const ch = content[i];
    if (ch === "/" && content[i + 1] === "/") {
      while (i < content.length && content[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && content[i + 1] === "*") {
      i += 2;
      while (i < content.length && !(content[i] === "*" && content[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (ch === "r" && (content[i + 1] === '"' || content[i + 1] === "#")) {
      const hashes = content.slice(i + 1).match(/^(#*)"/);
      if (hashes) {
        const terminator = `"${hashes[1]}`;
        const start = i + 1 + hashes[1].length + 1;
        const end = content.indexOf(terminator, start);
        i = end === -1 ? content.length : end + terminator.length;
        continue;
      }
    }
    if (ch === '"') {
      i++;
      while (i < content.length) {
        if (content[i] === "\\") {
          i += 2;
          continue;
        }
        if (content[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === "'") {
      if (content[i + 1] === "\\") {
        i += 4;
        continue;
      }
      if (content[i + 2] === "'") {
        i += 3;
        continue;
      }
      i += 2;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) return content.slice(startIdx, i);
    i++;
  }
  return content.slice(startIdx);
}

function skipRustRawString(args: string, start: number): number {
  const match = args.slice(start + 1).match(/^(#*)"/);
  if (!match) return start + 1;
  const terminator = `"${match[1]}`;
  const bodyStart = start + 1 + match[1].length + 1;
  const end = args.indexOf(terminator, bodyStart);
  return end === -1 ? args.length : end + terminator.length;
}

function topLevelVerbs(args: string): string[] {
  const verbs: string[] = [];
  let depth = 0;
  let i = 0;
  while (i < args.length) {
    const ch = args[i];
    if (
      (ch === "r" && (args[i + 1] === '"' || /^r(#*)"/.test(args.slice(i)))) ||
      (ch === "b" && args[i + 1] === "r" && (args[i + 2] === '"' || /^r(#*)"/.test(args.slice(i + 1))))
    ) {
      i = skipRustRawString(args, ch === "b" ? i + 1 : i);
      continue;
    }
    if (ch === '"') {
      i++;
      while (i < args.length) {
        if (args[i] === "\\") {
          i += 2;
          continue;
        }
        if (args[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === "'") {
      if (args[i + 1] === "\\") {
        i += 4;
        continue;
      }
      if (args[i + 2] === "'") {
        i += 3;
        continue;
      }
      i += 2;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    else if (depth === 0 && /[A-Za-z_]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(args[i - 1]))) {
      const ident = args.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/)?.[0] ?? "";
      const after = args.slice(i + ident.length).match(/^\s*\(/);
      if (after && new RegExp(`^(?:${RUST_VERBS})$`, "i").test(ident)) verbs.push(ident);
      i += ident.length;
      continue;
    }
    i++;
  }
  return verbs;
}

export function extractEndpointsFromRust(filePath: string, content: string): ContractEndpoint[] {
  const factory = endpointFactory(filePath);
  const code = maskComments(content);
  const spans = stringSpans(code);
  const isCode = (index: number) => !isInsideSpan(index, spans);
  let match: RegExpExecArray | null;

  const axumRouteRegex = /\.route\s*\(\s*"(\/[^"]*)"\s*,/g;
  while ((match = axumRouteRegex.exec(code)) !== null) {
    if (!isCode(match.index)) continue;
    const argsExpr = readRustArgs(code, match.index + match[0].length);
    for (const verb of topLevelVerbs(argsExpr)) {
      factory.push(verb, match[1], lineAt(code, match.index));
    }
  }

  const attrMacroRegex = new RegExp(`#\\[\\s*(?:actix_web::)?(${RUST_VERBS})\\s*\\(\\s*"(\\/[^"]*)"`, "gi");
  while ((match = attrMacroRegex.exec(code)) !== null) {
    if (!isCode(match.index)) continue;
    factory.push(match[1], match[2], lineAt(code, match.index));
  }

  const laravelRustRegex = new RegExp(`\\bRoute::(${RUST_VERBS})\\s*\\(\\s*"(\\/[^"]*)"`, "gi");
  while ((match = laravelRustRegex.exec(code)) !== null) {
    if (!isCode(match.index)) continue;
    factory.push(match[1], match[2], lineAt(code, match.index));
  }

  return factory.endpoints;
}
