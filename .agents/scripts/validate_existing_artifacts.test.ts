import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  collectMarkdownArtifacts,
  extractH2Headings,
  main,
  normalizeDiffPaths,
  normalizeStatusPaths,
  parseArgs,
  REQUIRED_LIVING_DOCS,
  selectChangedArtifacts,
  validateLivingDoc,
} from "./validate_existing_artifacts";

const OVERVIEW_DOC = `---
title: Visión General
tipo: overview
estado: activo
fecha: 2026-12-16
tags: [overview, vsa, orca]
---

# Visión General

## Alcance

Consulta [Arquitectura](./architecture/architecture.md).

\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`

## Índice

- [Arquitectura](./architecture/architecture.md)
`;

const ARCH_DOC = `---
title: Arquitectura
tipo: arquitectura
stack_pack: stack-go
---

## Topología

Monolito modular.

## Fronteras y ADRs

Fronteras explícitas.
`;

const CHANGELOG_DOC = `---
title: Changelog
tipo: changelog
---

## [Unreleased]

- Init
`;

const API_DOC = `---
title: API
tipo: api_spec
---

## Modelos

DTO

## Endpoints

- **GET /api/resource**
`;

const DS_DOC = `---
title: UI
tipo: design_system
---

## Tokens

OK

## Componentes

OK
`;

const INVALID_DOC = `---
title: Documento con Slop
tipo: overview
tags: [t1, t2, t3, t4, t5, t6, t7, t8, t9, t10, t11]
---

## Alcance

Enlace roto [[PLANTILLA_architecture|Arquitectura]] y [local](file:///C:/repo/file.md).

## Índice

- link
`;

function makeRepo(): { cwd: string; write: (rel: string, content: string) => void; cleanup: () => void } {
  const cwd = mkdtempSync(join(tmpdir(), "ve-core-living-"));
  return {
    cwd,
    write: (rel, content) => {
      const full = join(cwd, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content, "utf-8");
    },
    cleanup: () => rmSync(cwd, { recursive: true, force: true }),
  };
}

function writeRequiredDocs(repo: ReturnType<typeof makeRepo>, overview = OVERVIEW_DOC): void {
  repo.write("artifacts/project_overview.md", overview);
  repo.write("artifacts/architecture/architecture.md", ARCH_DOC);
  repo.write("artifacts/CHANGELOG.md", CHANGELOG_DOC);
}

const DIFF_KEY = (ref: string) => `-c core.quotepath=false diff --name-only -z ${ref}...HEAD`;
const STATUS_KEY = "-c core.quotepath=false status --porcelain -z -uall";

function gitStub(responses: Record<string, string | null>) {
  return (args: string[]) => {
    const key = args.join(" ");
    return Object.prototype.hasOwnProperty.call(responses, key) ? responses[key] : null;
  };
}

function changeStub(diff = "", status = "", ref = "main") {
  return gitStub({ [DIFF_KEY(ref)]: diff, [STATUS_KEY]: status });
}

describe("Organic Living Docs Validator (validate_existing_artifacts.ts)", () => {
  describe("1. Boundary & Schema Contract (validateLivingDoc and CLI args)", () => {
    it("accepts a valid Living Doc with Mermaid and existing relative links", () => {
      const repo = makeRepo();
      try {
        writeRequiredDocs(repo);
        const file = join(repo.cwd, "artifacts/project_overview.md");
        const res = validateLivingDoc(OVERVIEW_DOC, file);
        expect(res.valid).toBe(true);
        expect(res.errors).toEqual([]);
      } finally {
        repo.cleanup();
      }
    });

    it("rejects >10 tags, [[PLANTILLA_*]] wikilinks, file:/// links, and broken sections", () => {
      const res = validateLivingDoc(INVALID_DOC);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes("Tags budget exceeded"))).toBe(true);
      expect(res.errors.some((e) => e.includes("[[PLANTILLA_*]]"))).toBe(true);
      expect(res.errors.some((e) => e.includes("file:///"))).toBe(true);
    });

    it("rejects nested YAML properties, invalid fecha, or missing title/tipo", () => {
      const nested = `---\ntipo: overview\nmeta:\n  owner: victor\nfecha: 16-12-2026\n---\n## Alcance\nx\n## Índice\ny`;
      const resNested = validateLivingDoc(nested);
      expect(resNested.valid).toBe(false);
      expect(resNested.errors.some((e) => e.includes("Nested YAML"))).toBe(true);
      expect(resNested.errors.some((e) => e.includes("fecha"))).toBe(true);

      const noTitle = `---\nestado: activo\n---\nSin título ni tipo`;
      const resNoTitle = validateLivingDoc(noTitle);
      expect(resNoTitle.valid).toBe(false);
      expect(resNoTitle.errors.some((e) => e.includes("title"))).toBe(true);
    });

    it("accepts canonical skeletons per tipo and ignores headings inside fenced code", () => {
      expect(validateLivingDoc(ARCH_DOC).valid).toBe(true);
      expect(validateLivingDoc(CHANGELOG_DOC).valid).toBe(true);
      expect(validateLivingDoc(API_DOC).valid).toBe(true);
      expect(validateLivingDoc(DS_DOC).valid).toBe(true);
      expect(extractH2Headings("## Real\n```md\n## Falso\n```\n## Segundo")).toEqual(["Real", "Segundo"]);
    });

    it("validates api_spec index, files under api/, and historical CHANGELOG_v1.md", () => {
      const repo = makeRepo();
      try {
        writeRequiredDocs(repo);
        repo.write(
          "artifacts/CHANGELOG_v1.md",
          "---\ntitle: Changelog v1\ntipo: changelog\n---\n## [1.0.0] - 2026-01-01\n- Release",
        );
        repo.write(
          "artifacts/architecture/api_spec.md",
          "---\ntitle: API\ntipo: api_spec\n---\n## Índice\n- [Auth](./api/auth.md)",
        );
        repo.write(
          "artifacts/architecture/api/auth.md",
          "---\ntitle: Auth API\ntipo: api_spec\n---\n## Modelos\nUser\n## Endpoints\n- **POST /api/auth/login**",
        );
        const collected = collectMarkdownArtifacts(repo.cwd);
        expect(collected).toContain("artifacts/CHANGELOG_v1.md");
        expect(collected).toContain("artifacts/architecture/api/auth.md");
        expect(main([], { cwd: repo.cwd, log: () => {} })).toBe(0);
      } finally {
        repo.cleanup();
      }
    });

    it("rejects documents missing required ## sections or stack_pack", () => {
      const badOverview = `---\ntitle: V\ntipo: overview\n---\n\`\`\`md\n## Alcance\n## Índice\n\`\`\``;
      const resOverview = validateLivingDoc(badOverview);
      expect(resOverview.valid).toBe(false);
      expect(resOverview.errors.some((e) => e.includes("## Alcance"))).toBe(true);

      const badArch = `---\ntitle: A\ntipo: arquitectura\n---\n## Topología\nSin fronteras ni stack_pack`;
      const resArch = validateLivingDoc(badArch);
      expect(resArch.valid).toBe(false);
      expect(resArch.errors.some((e) => e.includes("stack_pack"))).toBe(true);
      expect(resArch.errors.some((e) => e.includes("## Fronteras"))).toBe(true);

      const badChangelog = `---\ntitle: C\ntipo: changelog\n---\n## Notas sueltas`;
      expect(validateLivingDoc(badChangelog).valid).toBe(false);

      const badApi = `---\ntitle: API\ntipo: api_spec\n---\n## Modelos`;
      expect(validateLivingDoc(badApi).errors.some((e) => e.includes("## Endpoints"))).toBe(true);

      const badDs = `---\ntitle: DS\ntipo: design_system\n---\n## Tokens`;
      expect(validateLivingDoc(badDs).errors.some((e) => e.includes("## Componentes"))).toBe(true);
    });

    it("parses --changed, --base, --verbose flags and normalizes git paths", () => {
      expect(parseArgs(["--changed", "--base", "origin/main"])).toEqual({
        changed: true,
        base: "origin/main",
        verbose: false,
        help: false,
      });
      expect(parseArgs(["--verbose"])).toEqual({
        changed: false,
        verbose: true,
        help: false,
      });
      expect(normalizeDiffPaths("artifacts\\architecture\\architecture.md\n./src/a.ts\n")).toEqual([
        "artifacts/architecture/architecture.md",
        "src/a.ts",
      ]);
      expect(normalizeStatusPaths("R  old.md -> artifacts/project_overview.md\n")).toEqual([
        "artifacts/project_overview.md",
      ]);
    });
  });

  describe("2. Business Happy Path (full organic and diff-scoped)", () => {
    it("validates the full repository requiring only base Living Docs (no deltas)", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main([], { cwd: repo.cwd, log: (l) => logs.push(l) });
        expect(exitCode).toBe(0);
        expect(logs.join("\n")).toContain("ALL 3 PASSED");
        expect(REQUIRED_LIVING_DOCS).toHaveLength(3);
      } finally {
        repo.cleanup();
      }
    });

    it("includes optional docs like api_spec.md only when they exist in artifacts/", () => {
      const repo = makeRepo();
      try {
        writeRequiredDocs(repo);
        repo.write("artifacts/architecture/api_spec.md", API_DOC);
        const collected = collectMarkdownArtifacts(repo.cwd);
        expect(collected).toEqual([
          "artifacts/CHANGELOG.md",
          "artifacts/architecture/api_spec.md",
          "artifacts/architecture/architecture.md",
          "artifacts/project_overview.md",
        ]);
      } finally {
        repo.cleanup();
      }
    });

    it("in --changed mode validates only Living Docs modified in the diff", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main(["--changed", "--base", "main"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: changeStub("artifacts/project_overview.md\0README.md\0"),
        });
        expect(exitCode).toBe(0);
        expect(logs.join("\n")).toContain("[PASS] artifacts/project_overview.md");
        expect(logs.join("\n")).toContain("ALL 1 PASSED");
      } finally {
        repo.cleanup();
      }
    });
  });

  describe("3. Domain Invariants & Edge Cases (errors and fail-closed)", () => {
    it("fails with exit code 1 if a required Living Doc is missing", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        repo.write("artifacts/project_overview.md", OVERVIEW_DOC);
        repo.write("artifacts/architecture/architecture.md", ARCH_DOC);
        const exitCode = main([], { cwd: repo.cwd, log: (l) => logs.push(l) });
        expect(exitCode).toBe(1);
        expect(logs.join("\n")).toContain("Required Living Doc not found: 'artifacts/CHANGELOG.md'");
      } finally {
        repo.cleanup();
      }
    });

    it("fails with exit code 1 when a changed Living Doc is invalid", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo, INVALID_DOC);
        const exitCode = main(["--changed", "--base", "main"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: changeStub("artifacts/project_overview.md\0"),
        });
        expect(exitCode).toBe(1);
        expect(logs.join("\n")).toContain("[FAIL] artifacts/project_overview.md");
      } finally {
        repo.cleanup();
      }
    });

    it("ignores deleted files and exits 0 when there are no changes in artifacts/", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const selected = selectChangedArtifacts(["artifacts/planning/task.md"], repo.cwd);
        expect(selected).toEqual([]);
        const exitCode = main(["--changed", "--base", "main"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: changeStub("artifacts/planning/task.md\0", "D  artifacts/planning/task.md\0"),
        });
        expect(exitCode).toBe(0);
        expect(logs.join("\n")).toContain("Nothing to validate");
      } finally {
        repo.cleanup();
      }
    });

    it("fails closed with code 1 when explicit --base cannot be resolved in git diff", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        const exitCode = main(["--changed", "--base", "origin/nonexistent-xyz"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: gitStub({}),
        });
        expect(exitCode).toBe(1);
        expect(logs.join("\n")).toContain("origin/nonexistent-xyz");
      } finally {
        repo.cleanup();
      }
    });

    it("exits with code 0 when help is requested", () => {
      const logs: string[] = [];
      const exitCode = main(["--help"], { cwd: process.cwd(), log: (l) => logs.push(l) });
      expect(exitCode).toBe(0);
      expect(logs.join("\n")).toContain("Usage: bun .agents/scripts/validate_existing_artifacts.ts");
    });
  });

  describe("4. Kaizen K2 (Compact output and --verbose)", () => {
    it("full OK mode emits 1 compact line [OK] Living Docs: ALL N PASSED", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main([], { cwd: repo.cwd, log: (l) => logs.push(l) });
        expect(exitCode).toBe(0);
        expect(logs).toEqual(["[OK] Living Docs: ALL 3 PASSED"]);
      } finally {
        repo.cleanup();
      }
    });

    it("--changed OK mode emits 1 line with [PASS] path and ALL N PASSED", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main(["--changed", "--base", "main"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: changeStub("artifacts/project_overview.md\0artifacts/architecture/architecture.md\0"),
        });
        expect(exitCode).toBe(0);
        expect(logs.length).toBe(1);
        expect(logs[0]).toContain("[PASS] artifacts/project_overview.md");
        expect(logs[0]).toContain("[PASS] artifacts/architecture/architecture.md");
        expect(logs[0]).toContain("ALL 2 PASSED");
      } finally {
        repo.cleanup();
      }
    });

    it("no changes in --changed emits 1 line 'No Living Docs changes. Nothing to validate.'", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main(["--changed", "--base", "main"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: changeStub("README.md\0"),
        });
        expect(exitCode).toBe(0);
        expect(logs).toEqual(["No Living Docs changes. Nothing to validate."]);
      } finally {
        repo.cleanup();
      }
    });

    it("on failure keeps [FAIL] path, readable flat bullets, and FAILURES DETECTED", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo, INVALID_DOC);
        const exitCode = main([], { cwd: repo.cwd, log: (l) => logs.push(l) });
        expect(exitCode).toBe(1);
        const out = logs.join("\n");
        expect(out).toContain("[FAIL] artifacts/project_overview.md");
        expect(out).toContain("FAILURES DETECTED");
        expect(out).not.toContain("Errors:");
        const tagLine = logs.find((l) => l.includes("Tags budget exceeded"));
        expect(tagLine?.startsWith("- ")).toBe(true);
        const fileLinkLine = logs.find((l) => l.includes("file:///"));
        expect(fileLinkLine?.startsWith("- ")).toBe(true);
      } finally {
        repo.cleanup();
      }
    });

    it("--verbose restores banner and one [PASS] line per document", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main(["--verbose"], { cwd: repo.cwd, log: (l) => logs.push(l) });
        expect(exitCode).toBe(0);
        const out = logs.join("\n");
        expect(out).toContain("=== VALIDATING 3 ORGANIC LIVING DOC(S) UNDER artifacts/ ===");
        expect(logs.some((l) => l.startsWith("[PASS] artifacts/project_overview.md (Valid: true)"))).toBe(true);
        expect(logs.some((l) => l.startsWith("[PASS] artifacts/architecture/architecture.md (Valid: true)"))).toBe(
          true,
        );
        expect(logs.some((l) => l.startsWith("[PASS] artifacts/CHANGELOG.md (Valid: true)"))).toBe(true);
        expect(out).toContain("ALL 3 PASSED");
      } finally {
        repo.cleanup();
      }
    });

    it("--verbose --changed includes Base ref and diff-scoped banner", () => {
      const repo = makeRepo();
      const logs: string[] = [];
      try {
        writeRequiredDocs(repo);
        const exitCode = main(["--changed", "--base", "main", "--verbose"], {
          cwd: repo.cwd,
          log: (l) => logs.push(l),
          git: changeStub("artifacts/project_overview.md\0"),
        });
        expect(exitCode).toBe(0);
        const out = logs.join("\n");
        expect(out).toContain("=== VALIDATING 1 CHANGED LIVING DOC(S) (diff-scoped) ===");
        expect(out).toContain("Base ref: main");
        expect(out).toContain("[PASS] artifacts/project_overview.md (Valid: true)");
      } finally {
        repo.cleanup();
      }
    });
  });
});
