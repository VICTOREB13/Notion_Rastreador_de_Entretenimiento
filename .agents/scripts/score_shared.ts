import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

export interface DimensionCheck {
  name: string;
  maxScore: number;
  score: number;
  details?: string;
}
export interface DimensionScore {
  name: string;
  maxScore: number;
  score: number;
  checks: DimensionCheck[];
}
export interface Deduction {
  dimension: string;
  rule: string;
  points: number;
  file?: string;
  message: string;
  suggestion: string;
  causeType: "Code Defect" | "Infra/Config Defect";
}

export const addDed = (
  d: Deduction[],
  dim: string,
  rule: string,
  pts: number,
  msg: string,
  sug: string,
  cause: "Code Defect" | "Infra/Config Defect",
  file?: string,
) => d.push({ dimension: dim, rule, points: pts, file, message: msg, suggestion: sug, causeType: cause });

/** Segment-safe ignore list shared by every traversal helper (never an unanchored substring match). */
export const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "target",
  "bin",
  "vendor",
  ".venv",
  ".dart_tool",
  ".next",
  "out",
  "coverage",
  "playwright-report",
  "test-results",
  "_workspace",
  ".agents",
]);

export function isIgnoredDirName(name: string): boolean {
  return IGNORED_DIRS.has(name);
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function toPosixPath(path: string): string {
  return path.replace(/\\/g, "/");
}

export function relativePosix(cwd: string, file: string): string {
  return toPosixPath(relative(cwd, file));
}

/** Segment-boundary match: `resource` matches `features/resource/x.ts` but never `my-resource-app/`. */
export function hasPathSegment(text: string, segment: string, allowDot = true): boolean {
  const esc = escapeRegex(segment);
  const tail = allowDot ? "(?:[\\\\/]|\\.|$)" : "(?:[\\\\/]|$)";
  return new RegExp(`(?:^|[\\\\/])${esc}${tail}`, "i").test(toPosixPath(text));
}

export function countLines(content: string): number {
  const normalized = content.endsWith("\n") ? content.slice(0, -1) : content;
  if (normalized === "") return 0;
  return normalized.split(/\r?\n/).length;
}

export function isTestFileName(name: string): boolean {
  return (
    /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(name) ||
    /_test\.(?:go|dart)$/i.test(name) ||
    /^test_.*\.py$/i.test(name)
  );
}

/**
 * Recursive file finder. Ignored directories are skipped by exact segment name, so
 * `distributed-app/` is scanned while `dist/` and `_workspace/` are not.
 * Passing `.agents` (or any ignored dir) as the root still traverses it explicitly.
 */
export function findFiles(dir: string, extRegex: RegExp, excludeRegex?: RegExp): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  const walk = (current: string) => {
    try {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const full = join(current, entry.name);
        if (entry.isDirectory()) {
          if (!isIgnoredDirName(entry.name)) walk(full);
        } else if (entry.isFile() && extRegex.test(entry.name)) {
          if (excludeRegex && excludeRegex.test(full)) continue;
          results.push(full);
        }
      }
    } catch {
      /* unreadable directory */
    }
  };
  walk(dir);
  return results;
}
