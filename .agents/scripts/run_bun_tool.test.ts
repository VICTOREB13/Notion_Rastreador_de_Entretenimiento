import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildToolArgs, resolveToolTargets, type BunToolMode } from "./run_bun_tool";

const SCRIPT_PATH = join(import.meta.dir, "run_bun_tool.ts");
const BASE_TARGETS = ["./.agents"];
const BASE_FMT_TARGETS = ["./.agents/scripts", "./.agents/skills/test-craft/scripts"];

function makeProject(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "run-bun-tool-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
  return root;
}

function withProject(files: Record<string, string>, fn: (cwd: string) => void): void {
  const cwd = makeProject(files);
  try {
    fn(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

describe("run_bun_tool.ts multi-stack target resolution", () => {
  it("resolves Go projects (cmd/ and internal/, no src/)", () => {
    withProject({ "cmd/api/main.go": "package main\n", "internal/users/routes.go": "package users\n" }, (cwd) => {
      expect(resolveToolTargets("lint", cwd)).toEqual(BASE_TARGETS);
      expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("fmt:check", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("test", cwd)).toEqual(BASE_TARGETS);
      expect(buildToolArgs("fmt:check", cwd)).toEqual([
        "fmt",
        "--no-script",
        "--check",
        "--end-of-line=auto",
        "--print-width=120",
        ...BASE_FMT_TARGETS,
      ]);
      expect(buildToolArgs("test", cwd)).toEqual(["test", "--config=.agents/bunfig.toml", "./.agents"]);
    });
  });

  it("resolves Rust projects with src/*.rs only and never adds JS roots", () => {
    withProject({ "src/main.rs": "fn main() {}\n", "src/features/editor/editor.rs": "pub fn open() {}\n" }, (cwd) => {
      expect(resolveToolTargets("lint", cwd)).toEqual(BASE_TARGETS);
      expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("fmt:check", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("test", cwd)).toEqual(BASE_TARGETS);
      for (const mode of ["lint", "fmt", "fmt:check", "test"] as BunToolMode[]) {
        expect(resolveToolTargets(mode, cwd)).not.toContain("./src");
      }
    });
  });

  it("resolves Flutter projects (lib/ and test/, no src/)", () => {
    withProject({ "lib/main.dart": "void main() {}\n", "test/widget_test.dart": "void main() {}\n" }, (cwd) => {
      expect(resolveToolTargets("lint", cwd)).toEqual(BASE_TARGETS);
      expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("test", cwd)).toEqual(BASE_TARGETS);
      for (const mode of ["lint", "fmt", "fmt:check", "test"] as BunToolMode[]) {
        expect(resolveToolTargets(mode, cwd)).not.toContain("./src");
      }
    });
  });

  it("resolves Next.js projects with app/*.tsx without requiring src/", () => {
    withProject(
      {
        "app/layout.tsx": "export default function Layout({ children }: { children: unknown }) { return children; }\n",
        "app/page.tsx": "export default function Page() { return null; }\n",
      },
      (cwd) => {
        expect(resolveToolTargets("lint", cwd)).toEqual([...BASE_TARGETS, "./app"]);
        expect(resolveToolTargets("fmt", cwd)).toEqual([...BASE_FMT_TARGETS, "./app"]);
        expect(resolveToolTargets("test", cwd)).toEqual(BASE_TARGETS);
        expect(buildToolArgs("lint", cwd)).toEqual(["lint", "--no-script", "./.agents", "./app"]);
        expect(buildToolArgs("fmt", cwd)).toEqual([
          "fmt",
          "--no-script",
          "--end-of-line=auto",
          "--print-width=120",
          ...BASE_FMT_TARGETS,
          "./app",
        ]);
      },
    );
  });

  it("adds ./src for tests only when src contains JS/TS test files", () => {
    withProject(
      {
        "src/features/resource/resource.test.ts": "export {};\n",
        "src/features/resource/resource.ts": "export {};\n",
      },
      (cwd) => {
        expect(resolveToolTargets("test", cwd)).toEqual(["./.agents", "./src"]);
        expect(resolveToolTargets("lint", cwd)).toEqual(["./.agents", "./src"]);
        expect(resolveToolTargets("fmt", cwd)).toEqual([...BASE_FMT_TARGETS, "./src"]);
        expect(buildToolArgs("test", cwd)).toEqual(["test", "--config=.agents/bunfig.toml", "./.agents", "./src"]);
      },
    );

    withProject({ "src/features/resource/resource.ts": "export {};\n" }, (cwd) => {
      expect(resolveToolTargets("test", cwd)).toEqual(["./.agents"]);
      expect(resolveToolTargets("lint", cwd)).toEqual(["./.agents", "./src"]);
    });
  });

  it("skips ignored directories when detecting active JS/TS roots", () => {
    withProject(
      {
        "src/node_modules/pkg/index.js": "module.exports = {};\n",
        "app/.next/server/chunk.js": "export {};\n",
      },
      (cwd) => {
        expect(resolveToolTargets("lint", cwd)).toEqual(BASE_TARGETS);
        expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
        expect(resolveToolTargets("test", cwd)).toEqual(BASE_TARGETS);
      },
    );
  });

  it("rejects missing or unknown modes with exit code 1", () => {
    for (const args of [[], ["bogus"]]) {
      const proc = Bun.spawnSync(["bun", SCRIPT_PATH, ...args], {
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(1);
      expect(proc.stderr.toString()).toContain("Usage: bun .agents/scripts/run_bun_tool.ts");
    }
  });
});
