import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildToolArgs, resolveToolTargets } from "./run_bun_tool";
import { scoreSkills } from "./score_skills";

const BASE_FMT_TARGETS = ["./.agents/scripts", "./.agents/skills/test-craft/scripts"];

function livingDocs(stackPack: string): Record<string, string> {
  return {
    "artifacts/project_overview.md": `---
title: Visión General
tipo: overview
fecha: 2026-12-16
tags: [overview]
---

## Alcance

Consulta [Arquitectura](./architecture/architecture.md).

## Índice

- [Arquitectura](./architecture/architecture.md)
`,
    "artifacts/architecture/architecture.md": `---
title: Arquitectura
tipo: arquitectura
stack_pack: ${stackPack}
---

## Topología

Monolito modular.

## Fronteras y ADRs

Fronteras explícitas.
`,
    "artifacts/CHANGELOG.md": `---
title: Changelog
tipo: changelog
---

## [Unreleased]

- Day 1
`,
  };
}

function withStack(files: Record<string, string>, fn: (cwd: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "greenfield-"));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = join(root, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content, "utf-8");
    }
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("Day-1 greenfield multi-stack portability", () => {
  it("scores and runs Go projects cleanly (cmd/ and internal/, no src/)", () => {
    const files = {
      ...livingDocs("stack-go"),
      "cmd/api/main.go": "package main\n\nfunc main() {}\n",
      "internal/server/routes.go": "package server\n\nfunc Routes() {}\n",
    };
    withStack(files, (cwd) => {
      const res = scoreSkills({ cwd });
      expect(res.score).toBe(100);
      expect(res.passed).toBe(true);
      expect(res.deductions).toEqual([]);
      expect(resolveToolTargets("lint", cwd)).toEqual(["./.agents"]);
      expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("test", cwd)).toEqual(["./.agents"]);
      expect(buildToolArgs("test", cwd)).toEqual(["test", "--config=.agents/bunfig.toml", "./.agents"]);
    });
  });

  it("scores and runs Rust projects cleanly (src/features/editor/*.rs without #[test])", () => {
    const files = {
      ...livingDocs("stack-rust"),
      "src/main.rs": "fn main() {}\n",
      "src/features/editor/editor.rs": "pub fn open_editor() {}\n",
    };
    withStack(files, (cwd) => {
      const res = scoreSkills({ cwd });
      expect(res.score).toBe(100);
      expect(res.passed).toBe(true);
      expect(res.deductions).toEqual([]);
      expect(res.dimensions.tdd.score).toBe(25);
      expect(resolveToolTargets("lint", cwd)).toEqual(["./.agents"]);
      expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("test", cwd)).toEqual(["./.agents"]);
      expect(buildToolArgs("fmt:check", cwd)).toEqual([
        "fmt",
        "--no-script",
        "--check",
        "--end-of-line=auto",
        "--print-width=120",
        ...BASE_FMT_TARGETS,
      ]);
    });
  });

  it("scores and runs Flutter projects cleanly (lib/ and test/, no src/)", () => {
    const files = {
      ...livingDocs("stack-mobile"),
      "lib/main.dart": ["void main() {", "  runApp(const App());", "}", "", "class App {", "  const App();", "}"].join(
        "\n",
      ),
      "test/widget_test.dart": [
        "void main() {",
        "  test('renders app', () {",
        "    const status = 200;",
        "    expect(status, equals(200));",
        "  });",
        "}",
      ].join("\n"),
    };
    withStack(files, (cwd) => {
      const res = scoreSkills({ cwd });
      expect(res.score).toBe(100);
      expect(res.passed).toBe(true);
      expect(res.deductions).toEqual([]);
      expect(resolveToolTargets("lint", cwd)).toEqual(["./.agents"]);
      expect(resolveToolTargets("fmt", cwd)).toEqual(BASE_FMT_TARGETS);
      expect(resolveToolTargets("test", cwd)).toEqual(["./.agents"]);
      for (const mode of ["lint", "fmt", "fmt:check", "test"] as const) {
        expect(resolveToolTargets(mode, cwd)).not.toContain("./src");
      }
    });
  });

  it("scores and runs React .tsx projects cleanly (app/src JS/TS roots detected)", () => {
    const files = {
      ...livingDocs("stack-enterprise"),
      "src/App.tsx": [
        "export default function App() {",
        "  return (",
        "    <main>",
        "      <h1>Hola</h1>",
        "      <button>Guardar</button>",
        "    </main>",
        "  );",
        "}",
      ].join("\n"),
      "src/App.test.tsx": [
        'import { expect, it } from "bun:test";',
        'it("renders app", () => {',
        "  const schema = { status: 200 };",
        "  expect(schema).toEqual({ status: 200 });",
        "});",
      ].join("\n"),
    };
    withStack(files, (cwd) => {
      const res = scoreSkills({ cwd });
      expect(res.score).toBe(100);
      expect(res.passed).toBe(true);
      expect(res.deductions).toEqual([]);
      expect(resolveToolTargets("lint", cwd)).toEqual(["./.agents", "./src"]);
      expect(resolveToolTargets("fmt", cwd)).toEqual([...BASE_FMT_TARGETS, "./src"]);
      expect(resolveToolTargets("test", cwd)).toEqual(["./.agents", "./src"]);
      expect(buildToolArgs("lint", cwd)).toEqual(["lint", "--no-script", "./.agents", "./src"]);
      expect(buildToolArgs("test", cwd)).toEqual(["test", "--config=.agents/bunfig.toml", "./.agents", "./src"]);
    });
  });
});
