import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  main,
  normalizeDiffPaths,
  normalizeStatusPaths,
  parseArgs,
  selectChangedArtifacts,
  validateLivingDoc,
} from "./validate_existing_artifacts";

const OVERVIEW = `---
title: Visión General
tipo: overview
estado: activo
fecha: 2026-12-16
tags: [overview, vsa]
---

# Visión General

## Alcance

Consulta [Arquitectura](./architecture/architecture.md).

## Índice

- [Arquitectura](./architecture/architecture.md)
`;

const ARCH = `---
title: Arquitectura
tipo: arquitectura
stack_pack: stack-enterprise
---

## Topología

Monolito modular.

## Fronteras y ADRs

Fronteras explícitas.
`;

const CHANGELOG = `---
title: Changelog
tipo: changelog
---

## [Unreleased]

- Init
`;

const DIFF_KEY = (ref: string) => `-c core.quotepath=false diff --name-only -z ${ref}...HEAD`;
const STATUS_KEY = "-c core.quotepath=false status --porcelain -z -uall";

function makeRepo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "living-docs-reg-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
  return root;
}

function changeStub(diff = "", status = "", ref = "main") {
  return (args: string[]) => {
    const key = args.join(" ");
    if (key === DIFF_KEY(ref)) return diff;
    if (key === STATUS_KEY) return status;
    return null;
  };
}

describe("validate_existing_artifacts.ts regressions", () => {
  it("decodes UTF-8 octal paths and preserves spaces in -z git output", () => {
    expect(normalizeDiffPaths('"artifacts/dise\\303\\261o.md"\0"artifacts/my doc.md"\0')).toEqual([
      "artifacts/diseño.md",
      "artifacts/my doc.md",
    ]);
    expect(normalizeStatusPaths('?? "artifacts/dise\\303\\261o.md"\0?? artifacts/my doc.md\0')).toEqual([
      "artifacts/diseño.md",
      "artifacts/my doc.md",
    ]);
    expect(normalizeDiffPaths("artifacts\\architecture\\architecture.md\n./src/a.ts\n")).toEqual([
      "artifacts/architecture/architecture.md",
      "src/a.ts",
    ]);
  });

  it("expands untracked artifacts/ directories to their markdown files", () => {
    const repo = makeRepo({
      "artifacts/project_overview.md": OVERVIEW,
      "artifacts/architecture/api_spec.md": "---\ntitle: API\ntipo: api_spec\n---\n",
      "artifacts/notes.txt": "ignored",
    });
    try {
      expect(selectChangedArtifacts(["artifacts/"], repo)).toEqual([
        "artifacts/architecture/api_spec.md",
        "artifacts/project_overview.md",
      ]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("fails closed in --changed mode when a required Living Doc was deleted", () => {
    const repo = makeRepo({
      "artifacts/project_overview.md": OVERVIEW,
      "artifacts/architecture/architecture.md": ARCH,
    });
    const logs: string[] = [];
    try {
      const exitCode = main(["--changed", "--base", "main"], {
        cwd: repo,
        log: (l) => logs.push(l),
        git: changeStub("artifacts/project_overview.md\0"),
      });
      expect(exitCode).toBe(1);
      const out = logs.join("\n");
      expect(out).toContain("[FAIL] artifacts/CHANGELOG.md");
      expect(out).toContain("- Required Living Doc not found: 'artifacts/CHANGELOG.md'.");
      expect(out).toContain("Living Docs Result: FAILURES DETECTED");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("strips inline YAML comments after tags and fecha and validates calendar dates", () => {
    const commented = `---
title: T
tipo: overview
fecha: 2026-12-16 # fecha de corte
tags: [a, b, c] # comentario
---

## Alcance

x

## Índice

y
`;
    expect(validateLivingDoc(commented).valid).toBe(true);

    const invalidDate = (fecha: string) =>
      validateLivingDoc(`---\ntitle: T\ntipo: overview\nfecha: ${fecha}\n---\n## Alcance\nx\n## Índice\ny`);
    expect(invalidDate("2026-02-30").errors.some((e) => e.includes("fecha"))).toBe(true);
    expect(invalidDate("2026-13-01").errors.some((e) => e.includes("fecha"))).toBe(true);
    expect(invalidDate("2024-02-29").valid).toBe(true);
  });

  it("ignores links, file:/// and placeholders inside fenced or inline code", () => {
    const doc = `---
title: T
tipo: overview
---

## Alcance

\`\`\`md
[Roto](./missing.md)
[Local](file:///C:/repo/file.md)
[[PLANTILLA_architecture]]
\`\`\`

Inline \`[Roto](./missing.md)\` y \`[[PLANTILLA_architecture]]\`.

## Índice

- ok
`;
    const result = validateLivingDoc(doc);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("reports broken relative Markdown links while ignoring external or anchor links", () => {
    const repo = makeRepo({ "artifacts/architecture/architecture.md": ARCH });
    try {
      const filePath = join(repo, "artifacts", "project_overview.md");
      const validDoc = `---
title: V
tipo: overview
---

## Alcance

- [Arquitectura](./architecture/architecture.md)
- [Externo](https://example.com/guia.md)
- [Ancla](#seccion)

## Índice

- ok
`;
      expect(validateLivingDoc(validDoc, filePath).valid).toBe(true);

      const brokenDoc = validDoc.replace("./architecture/architecture.md", "./missing.md");
      const broken = validateLivingDoc(brokenDoc, filePath);
      expect(broken.valid).toBe(false);
      expect(broken.errors.some((e) => e.includes("Broken relative Markdown link './missing.md'"))).toBe(true);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("does not let --base swallow --verbose", () => {
    expect(parseArgs(["--changed", "--base", "--verbose"])).toEqual({
      changed: true,
      verbose: true,
      help: false,
    });
    expect(parseArgs(["--changed", "--base", "main", "--verbose"])).toEqual({
      changed: true,
      base: "main",
      verbose: true,
      help: false,
    });
  });

  it("accepts optional ./ in partitioned api_spec indexes with existing targets", () => {
    const repo = makeRepo({
      "artifacts/architecture/api/auth.md": `---
title: Auth API
tipo: api_spec
---

## Modelos

User

## Endpoints

- **POST /api/auth/login**
`,
    });
    try {
      const index = join(repo, "artifacts", "architecture", "api_spec.md");
      const withDot = `---
title: API
tipo: api_spec
---

## Índice

- [Auth](./api/auth.md)
`;
      const withoutDot = withDot.replace("./api/auth.md", "api/auth.md");
      expect(validateLivingDoc(withDot, index).valid).toBe(true);
      expect(validateLivingDoc(withoutDot, index).valid).toBe(true);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("accepts English architecture headings and requires stack_pack", () => {
    const englishBoundaries = `---
title: Architecture
tipo: architecture
stack_pack: stack-go
---

## Topology

Modular monolith.

## Boundaries

Explicit contracts.
`;
    expect(validateLivingDoc(englishBoundaries).valid).toBe(true);

    const englishAdrs = englishBoundaries.replace("## Boundaries", "## ADRs");
    expect(validateLivingDoc(englishAdrs).valid).toBe(true);

    const missingStack = englishBoundaries.replace("stack_pack: stack-go\n", "");
    const result = validateLivingDoc(missingStack);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("stack_pack"))).toBe(true);
  });

  it("validates the full repo mode still requires the three base Living Docs", () => {
    const repo = makeRepo({
      "artifacts/project_overview.md": OVERVIEW,
      "artifacts/architecture/architecture.md": ARCH,
      "artifacts/CHANGELOG.md": CHANGELOG,
    });
    const logs: string[] = [];
    try {
      const exitCode = main([], { cwd: repo, log: (l) => logs.push(l) });
      expect(exitCode).toBe(0);
      expect(logs).toEqual(["[OK] Living Docs: ALL 3 PASSED"]);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
