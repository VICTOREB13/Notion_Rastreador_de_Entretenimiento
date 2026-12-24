import { existsSync } from "node:fs";
import { join } from "node:path";
import { findFiles } from "./score_shared";

export type BunToolMode = "lint" | "fmt" | "fmt:check" | "test";

const LINT_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/i;
const FMT_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs|json|css)$/i;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const ROOTS = ["src", "app", "lib", "features"];

function hasMatching(root: string, cwd: string, regex: RegExp): boolean {
  const dir = join(cwd, root);
  return existsSync(dir) && findFiles(dir, regex).length > 0;
}

function activeRoots(cwd: string, regex: RegExp): string[] {
  return ROOTS.filter((root) => hasMatching(root, cwd, regex)).map((root) => `./${root}`);
}

export function resolveToolTargets(mode: BunToolMode, cwd: string): string[] {
  if (mode === "lint") return ["./.agents", ...activeRoots(cwd, LINT_EXT)];
  if (mode === "fmt" || mode === "fmt:check") {
    return ["./.agents/scripts", "./.agents/skills/test-craft/scripts", ...activeRoots(cwd, FMT_EXT)];
  }
  const targets = ["./.agents"];
  const src = join(cwd, "src");
  if (existsSync(src) && findFiles(src, TEST_FILE).length > 0) targets.push("./src");
  return targets;
}

export function buildToolArgs(mode: BunToolMode, cwd: string): string[] {
  const targets = resolveToolTargets(mode, cwd);
  if (mode === "lint") return ["lint", "--no-script", ...targets];
  if (mode === "fmt") return ["fmt", "--no-script", "--end-of-line=auto", "--print-width=120", ...targets];
  if (mode === "fmt:check") {
    return ["fmt", "--no-script", "--check", "--end-of-line=auto", "--print-width=120", ...targets];
  }
  return ["test", "--config=.agents/bunfig.toml", ...targets];
}

export function runBunTool(mode: BunToolMode, cwd = process.cwd()): number {
  const result = Bun.spawnSync([process.execPath, ...buildToolArgs(mode, cwd)], {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  return result.exitCode ?? 1;
}

if (import.meta.main) {
  const mode = process.argv[2] as BunToolMode | undefined;
  if (!mode || !["lint", "fmt", "fmt:check", "test"].includes(mode)) {
    console.error("Usage: bun .agents/scripts/run_bun_tool.ts <lint|fmt|fmt:check|test>");
    process.exit(1);
  }
  process.exit(runBunTool(mode));
}
