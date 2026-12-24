import { existsSync, readdirSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { IGNORED_DIRS } from "../../../scripts/score_shared";
import { maskStringsAndComments } from "./test_mask";

export interface TestViolation {
  file: string;
  line: number;
  rule: string;
  message: string;
  severity: "error" | "warning";
  snippet?: string;
}

export interface TestBlock {
  name: string;
  body: string;
  maskedBody: string;
  line: number;
}

const TEST_FILE_RE = /\.(?:test|spec)\.[cm]?[jt]sx?$|_test\.(?:dart|go)$/i;

export function isSliceTest(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, "/");
  return (
    /(?:^|\/)features\/[^/]+\/(?:.*\/)?[^/]+\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(norm) ||
    /(?:^|\/)features\/[^/]+\/__tests__\//i.test(norm) ||
    /(?:^|\/)(?:lib|test)\/features\/[^/]+\/[^/]+_test\.dart$/i.test(norm) ||
    /(?:^|\/)test\/features\/[^/]+_test\.dart$/i.test(norm)
  );
}

export function extractTestBlocks(content: string, masked: string): TestBlock[] {
  const blocks: TestBlock[] = [];
  const callRegex = /\b(?:it|test|testWidgets)(?:\.(?:only|skip|concurrent|todo))?\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = callRegex.exec(masked)) !== null) {
    const openParen = match.index + match[0].length - 1;
    let depth = 1;
    let comma = -1;
    let closeParen = masked.length;
    for (let pos = openParen + 1; pos < masked.length; pos++) {
      const ch = masked[pos];
      if (ch === "(") depth++;
      else if (ch === ")") {
        depth--;
        if (depth === 0) {
          closeParen = pos;
          break;
        }
      } else if (ch === "," && depth === 1 && comma === -1) {
        comma = pos;
      }
    }
    if (comma === -1 || comma >= closeParen) continue;
    const scan = comma + 1;
    let bodyStart: number;
    const afterComma = masked.slice(scan, closeParen);
    const fnMatch = afterComma.match(/^\s*(?:async\s+)?function\b/);
    if (fnMatch) {
      let p = scan + fnMatch[0].length;
      while (p < closeParen && masked[p] !== "(") p++;
      let d = 0;
      for (; p < closeParen; p++) {
        if (masked[p] === "(") d++;
        else if (masked[p] === ")" && --d === 0) {
          p++;
          break;
        }
      }
      while (p < closeParen && masked[p] !== "{") p++;
      bodyStart = p;
    } else {
      const arrow = masked.indexOf("=>", scan);
      if (arrow !== -1 && arrow < closeParen) {
        let p = arrow + 2;
        while (p < closeParen && /\s/.test(masked[p])) p++;
        if (masked[p] !== "{") continue;
        bodyStart = p;
      } else {
        const brace = masked.indexOf("{", scan);
        if (brace === -1 || brace >= closeParen) continue;
        bodyStart = brace;
      }
    }
    if (bodyStart === -1 || bodyStart >= closeParen) continue;
    let braceDepth = 1;
    let end = closeParen;
    for (let p = bodyStart + 1; p < closeParen; p++) {
      if (masked[p] === "{") braceDepth++;
      else if (masked[p] === "}") {
        braceDepth--;
        if (braceDepth === 0) {
          end = p;
          break;
        }
      }
    }
    const rawName = content.slice(openParen + 1, comma).trim();
    let name = rawName || "unnamed";
    if (rawName.length >= 2 && (rawName[0] === '"' || rawName[0] === "'" || rawName[0] === "`")) {
      const quote = rawName[0];
      if (rawName.endsWith(quote)) name = rawName.slice(1, -1) || "unnamed";
    }
    blocks.push({
      name,
      body: content.slice(bodyStart + 1, end),
      maskedBody: masked.slice(bodyStart + 1, end),
      line: content.slice(0, match.index).split("\n").length,
    });
    callRegex.lastIndex = Math.max(callRegex.lastIndex, end);
  }
  return blocks;
}

const TRIAD_BOUNDARY =
  /\b(?:boundary|boundaries|schema|schemas|dto|validate|validation|validator|safeParse|zod|strict|400|invalid|invalidType)\b/i;
const TRIAD_HAPPY = /\b(?:happy|happyPath|success|200|201|create[sd]?|returns?)\b/i;
const TRIAD_INVARIANTS =
  /\b(?:invariant|invariants?|edge|limit|offset|404|409|conflict|duplicate[sd]?|notFound|not_found|immutab\w*)\b/i;

export function checkCanonicalTriad(filePath: string, content: string, force = false): TestViolation[] {
  if (!force && !isSliceTest(filePath)) return [];
  const masked = maskStringsAndComments(content);
  const missing: string[] = [];
  if (!TRIAD_BOUNDARY.test(masked)) missing.push("1. Boundary/Schema Contract");
  if (!TRIAD_HAPPY.test(masked)) missing.push("2. Business Happy Path");
  if (!TRIAD_INVARIANTS.test(masked)) missing.push("3. Domain Invariants & Edge Cases");

  if (missing.length > 0) {
    return [
      {
        file: filePath,
        line: 1,
        rule: "structure/triad-incomplete",
        message: `Slice suite does not cover the full Canonical Triad. Missing: ${missing.join(", ")}.`,
        severity: "warning",
        snippet: `Expected triad: Boundary, Happy Path, Invariants/Edge Cases`,
      },
    ];
  }
  return [];
}

export function findTestFiles(targetPath: string): string[] {
  const resolved = isAbsolute(targetPath) ? targetPath : resolve(process.cwd(), targetPath);
  if (!existsSync(resolved)) return [];
  if (statSync(resolved).isFile()) return TEST_FILE_RE.test(resolved) ? [resolved] : [];

  const files: string[] = [];
  const walk = (dir: string) => {
    try {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const sub = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!IGNORED_DIRS.has(entry.name)) walk(sub);
        } else if (entry.isFile() && TEST_FILE_RE.test(entry.name)) {
          files.push(sub);
        }
      }
    } catch {
      return;
    }
  };
  walk(resolved);
  return files;
}
