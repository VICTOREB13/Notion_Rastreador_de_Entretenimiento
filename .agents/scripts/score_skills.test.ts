import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  findLooseZodSchemas,
  formatCompactReport,
  formatTerminalReport,
  scoreODD,
  scoreSDD,
  scoreSkills,
  scoreStructural,
  scoreTDD,
} from "./score_skills";
import type { SkillScorerResult } from "./score_skills";

const SCRIPT_PATH = join(import.meta.dir, "score_skills.ts");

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

## Índice

- [Arquitectura](./architecture/architecture.md)
`;

const ARCH_DOC = `---
title: Arquitectura
tipo: arquitectura
stack_pack: stack-enterprise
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

Vertical Slice: resource

## Modelos

### ResourceDTO

- id: string

## Endpoints

- **GET /api/resource**
`;

const ROUTE_FILE = `import { Hono } from "hono";
import { ResourceQuerySchema } from "./resource.schema";

export function createResourceRoutes() {
  const app = new Hono();
  return app.get("/api/resource", (c) => {
    const parsed = ResourceQuerySchema.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: "invalid" }, 400);
    return c.json({ status: "success", data: [] }, 200);
  });
}
`;

const SCHEMA_FILE = `import { z } from "zod";

export const ResourceQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    offset: z.coerce.number().int().min(0).optional(),
  })
  .strict();
`;

const SLICE_TEST_FILE = `import { describe, expect, it } from "bun:test";
import { ResourceQuerySchema } from "./resource.schema";

describe("Vertical Slice: resource", () => {
  it("validates boundary schema and rejects invalid input", () => {
    const valid = ResourceQuerySchema.safeParse({ limit: "10", offset: "0" });
    expect(valid.success).toBe(true);
    const invalid = ResourceQuerySchema.safeParse({ limit: "abc" });
    expect(invalid.success).toBe(false);
  });

  it("returns happy path payload", () => {
    const result = { status: 200, success: true, data: [{ id: "res-1" }] };
    expect(result).toEqual({ status: 200, success: true, data: [{ id: "res-1" }] });
  });

  it("handles invariants edge duplicates", () => {
    const err = { status: 404, code: "not_found", offset: 0 };
    expect(err).toEqual({ status: 404, code: "not_found", offset: 0 });
  });
});
`;

function writeTree(root: string, files: Record<string, string>): void {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
}

function makeRepo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "skill-scorer-"));
  writeTree(root, files);
  return root;
}

const BASE_FILES: Record<string, string> = {
  "artifacts/project_overview.md": OVERVIEW_DOC,
  "artifacts/architecture/architecture.md": ARCH_DOC,
  "artifacts/CHANGELOG.md": CHANGELOG_DOC,
  "artifacts/architecture/api_spec.md": API_DOC,
  "src/features/resource/resource.route.ts": ROUTE_FILE,
  "src/features/resource/resource.schema.ts": SCHEMA_FILE,
  "src/features/resource/resource.test.ts": SLICE_TEST_FILE,
};

describe("SkillScorer VE-CORE Engine (hermetic fixtures)", () => {
  let cwd = "";

  beforeAll(() => {
    cwd = makeRepo(BASE_FILES);
  });

  afterAll(() => {
    if (cwd) rmSync(cwd, { recursive: true, force: true });
  });

  describe("1. Boundary & Schema Contract (SDD & API)", () => {
    it("returns complete typed structure with 4 dimensions of 25 pts", () => {
      const result = scoreSkills({ cwd });
      expect(result.score).toBe(100);
      expect(result.maxScore).toBe(100);
      expect(result.passed).toBe(true);
      expect(result.status).toBe("STATUS: CERTIFIED / MERGE READY");
      expect(result.dimensions.sdd.maxScore).toBe(25);
      expect(result.dimensions.structural.maxScore).toBe(25);
      expect(result.dimensions.tdd.maxScore).toBe(25);
      expect(result.dimensions.odd.maxScore).toBe(25);
      expect(result.deductions).toEqual([]);
      expect(result.diagnosis.type).toBe("N/A - Everything in Order");
    });

    it("scores the SDD dimension at 25 points in an aligned repository", () => {
      const sdd = scoreSDD(cwd);
      expect(sdd.score.score).toBe(25);
      expect(sdd.score.maxScore).toBe(25);
      expect(sdd.deductions).toEqual([]);
      expect(sdd.score.checks[0].score).toBe(15);
      expect(sdd.score.checks[1].score).toBe(10);
    });

    it("detects loose vs strict Zod schemas correctly with findLooseZodSchemas", () => {
      expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).strict();`)).toBe(0);
      expect(findLooseZodSchemas(`const s = z.object({ id: z.string() });`)).toBe(1);
      expect(findLooseZodSchemas(`const s = z.object({\n  name: z.string(),\n}).strict();`)).toBe(0);
      expect(
        findLooseZodSchemas(`const a = z.object({ a: z.string() }).strict();\nconst b = z.object({ b: z.number() });`),
      ).toBe(1);
      expect(findLooseZodSchemas(`const s = z.strictObject({ id: z.string() });`)).toBe(0);
      expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).describe("dto").strict();`)).toBe(0);
      expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).extend({ n: z.number() }).strict();`)).toBe(0);
      expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).strictish();`)).toBe(1);
    });

    it("filters correctly by existing slice ('resource') at 100/100 pts", () => {
      const resSlice = scoreSkills({ cwd, slice: "resource" });
      expect(resSlice.score).toBe(100);
      expect(resSlice.status).toBe("STATUS: CERTIFIED / MERGE READY");
      expect(resSlice.passed).toBe(true);
      expect(resSlice.deductions).toEqual([]);
    });

    it("penalizes and rejects nonexistent slices with SDD and TDD deductions", () => {
      const res = scoreSkills({ cwd, slice: "nonexistent_slice" });
      expect(res.score).toBe(60);
      expect(res.passed).toBe(false);
      expect(res.status).toBe("STATUS: REVISION REQUIRED");
      expect(res.diagnosis.type).toBe("Code Defect");
      const rules = res.deductions.map((d) => d.rule);
      expect(rules).toContain("sdd/unknown-slice");
      expect(rules).toContain("sdd/no-slice-route-validation");
      expect(rules).toContain("tdd/missing-slice-suite");
      expect(rules).toContain("tdd/deep-assertions");
      expect(res.deductions.reduce((acc, ded) => acc + ded.points, 0)).toBe(40);
    });

    it("rejects false positives from validate*() without safeParse/Zod .strict()", () => {
      const tmp = makeRepo({
        "artifacts/architecture/api_spec.md": "---\ntitle: API\n---\n- **GET /api/items**\n",
        "src/features/items/items.route.ts": `app.get("/api/items", () => validateItemsQuery({}));\n`,
        "src/features/items/items.schema.ts": `export function validateItemsQuery(q: any) { return q; }\n`,
      });
      try {
        const sdd = scoreSDD(tmp);
        expect(sdd.deductions.some((d) => d.rule === "sdd/boundary-validation")).toBe(true);
        expect(sdd.deductions.some((d) => d.rule === "sdd/missing-strict-schema")).toBe(true);

        writeFileSync(
          join(tmp, "src", "features", "items", "items.route.ts"),
          `const S = z.object({ id: z.string() }).strict();\napp.get("/api/items", (c) => c.json({}));\n`,
          "utf-8",
        );
        const unparsed = scoreSDD(tmp);
        expect(unparsed.deductions.some((d) => d.rule === "sdd/boundary-validation")).toBe(true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe("2. Business Happy Path", () => {
    it("gets 100/100 pts and STATUS: CERTIFIED in a clean repository", () => {
      const result = scoreSkills({ cwd });
      expect(result.score).toBe(100);
      expect(result.passed).toBe(true);
      expect(result.deductions).toHaveLength(0);
      expect(result.diagnosis.type).toBe("N/A - Everything in Order");
      expect(result.summary).toContain("100/100 pts (STATUS: CERTIFIED / MERGE READY)");
    });

    it("scores each of the 4 individual dimensions at 25 pts", () => {
      expect(scoreSDD(cwd).score.score).toBe(25);
      expect(scoreStructural(cwd).score.score).toBe(25);
      expect(scoreTDD(cwd).score.score).toBe(25);
      expect(scoreODD(cwd).score.score).toBe(25);
    });

    it("renders a readable terminal report with headers, dimensions, and diagnosis", () => {
      const report = formatTerminalReport(scoreSkills({ cwd }));
      expect(report).toContain("[OK] SKILLSCORER VE-CORE");
      expect(report).toContain("Contract Parity & Boundaries (SDD)");
      expect(report).toContain("Structural Quality & LoC Budgets");
      expect(report).toContain("Testing Craft & Anti-Flakiness (TDD)");
      expect(report).toContain("Organic Governance & Anti-Slop (ODD)");
      expect(report).toContain("STATUS: CERTIFIED / MERGE READY");
      expect(report).toContain("N/A - Everything in Order");
      expect(report).not.toContain("[WARN] DEDUCTIONS AND FRICTION DETECTED");
    });

    it("issues a certified-with-observations report when non-blocking deductions exist (>= 90 pts)", () => {
      const mockResult: SkillScorerResult = {
        ...scoreSkills({ cwd }),
        score: 95,
        deductions: [
          {
            dimension: "ODD",
            rule: "odd/minor-warning",
            points: 5,
            message: "Minor warning",
            suggestion: "Improve wording",
            causeType: "Infra/Config Defect",
          },
        ],
      };
      const report = formatTerminalReport(mockResult);
      expect(report).toContain("[WARN] DEDUCTIONS AND FRICTION DETECTED");
      expect(report).toContain("[-5 pts] [Infra/Config Defect] [odd/minor-warning]");
      expect(formatCompactReport(mockResult)).toContain("1 non-blocking warning(s) (use --verbose)");
    });
  });

  describe("3. Domain Invariants & Edge Cases", () => {
    it("organically omits SDD when no api_spec.md or HTTP routes exist", () => {
      const tmp = makeRepo({
        "artifacts/project_overview.md": "---\ntitle: CLI Tool\n---\nCLI puro\n",
        "artifacts/architecture/architecture.md": "---\ntitle: Arch\n---\nGo CLI\n",
        "artifacts/CHANGELOG.md": "---\ntitle: Changelog\n---\n## [Unreleased]\n",
      });
      try {
        expect(scoreSDD(tmp).score.score).toBe(25);
        expect(scoreODD(tmp).score.score).toBe(25);
        expect(scoreStructural(tmp).score.score).toBe(25);
        expect(scoreTDD(tmp).score.score).toBe(25);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it("classifies as Code Defect for code/test-only failures", () => {
      const res = scoreSkills({ cwd, slice: "nonexistent_slice" });
      expect(res.diagnosis.type).toBe("Code Defect");
      expect(res.diagnosis.summary).toContain("Defects found in code");
    });

    it("classifies as Infra/Config Defect when deductions are exclusively from Living Docs", () => {
      const oddRes = scoreODD("nonexistent_directory");
      expect(oddRes.score.score).toBeLessThan(25);
      expect(oddRes.deductions.length).toBeGreaterThan(0);
      expect(oddRes.deductions.every((d) => d.causeType === "Infra/Config Defect")).toBe(true);
    });

    it("classifies as Hybrid Defect when code and Living Docs deductions coexist", () => {
      const tmp = makeRepo({});
      try {
        const res = scoreSkills({ cwd: tmp, slice: "ghost" });
        expect(res.diagnosis.type).toBe("Hybrid Defect");
        expect(res.passed).toBe(false);
        expect(res.deductions.some((d) => d.causeType === "Code Defect")).toBe(true);
        expect(res.deductions.some((d) => d.causeType === "Infra/Config Defect")).toBe(true);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe("4. CLI Subprocess & Exit Codes", () => {
    const runCli = (args: string[], runCwd = cwd) =>
      Bun.spawnSync(["bun", SCRIPT_PATH, ...args], { cwd: runCwd, stdout: "pipe", stderr: "pipe" });

    it("CLI runs and returns exit code 0 in an aligned fixture", () => {
      const proc = runCli([]);
      expect(proc.exitCode).toBe(0);
      expect(proc.stdout.toString()).toContain("STATUS: CERTIFIED / MERGE READY");
      expect(proc.stdout.toString()).toContain("Global Score: 100 / 100 pts");
    });

    it("CLI with --json flag returns structured JSON and exit code 0", () => {
      const proc = runCli(["--json"]);
      expect(proc.exitCode).toBe(0);
      const parsed = JSON.parse(proc.stdout.toString());
      expect(parsed.score).toBe(100);
      expect(parsed.passed).toBe(true);
      expect(parsed.dimensions.sdd.score).toBe(25);
    });

    it("CLI with --slice resource flag returns exit code 0", () => {
      const proc = runCli(["--slice", "resource"]);
      expect(proc.exitCode).toBe(0);
      expect(proc.stdout.toString()).toContain("STATUS: CERTIFIED / MERGE READY");
    });

    it("CLI with nonexistent --slice flag returns exit code 1 and reconciles deductions", () => {
      const proc = runCli(["--slice", "nonexistent_slice"]);
      expect(proc.exitCode).toBe(1);
      const out = proc.stdout.toString();
      expect(out).toContain("STATUS: REVISION REQUIRED");
      expect(out).toContain("Global Score: 60 / 100 pts");
      expect(out).toContain("Dimensions:");
      expect(out).toContain("(use --verbose for full breakdown)");
      expect(out).toContain("[-15 pts] [Code Defect] [sdd/unknown-slice]");
    });

    it("CLI with --allow-warning flag returns exit code 0 on failures", () => {
      const proc = runCli(["--slice", "nonexistent_slice", "--allow-warning"]);
      expect(proc.exitCode).toBe(0);
      expect(proc.stdout.toString()).toContain("STATUS: REVISION REQUIRED");
    });

    it("CLI rejects unknown flags and missing --slice values with exit code 1", () => {
      expect(runCli(["--bogus"]).exitCode).toBe(1);
      expect(runCli(["--slice"]).exitCode).toBe(1);
      expect(runCli(["--slice", "--json"]).exitCode).toBe(1);
      expect(runCli(["--bogus"]).stderr.toString()).toContain("Unknown option '--bogus'");
    });

    it("CLI with --help flag shows usage and exits with code 0", () => {
      const proc = runCli(["--help"]);
      expect(proc.exitCode).toBe(0);
      expect(proc.stdout.toString()).toContain("Usage: bun .agents/scripts/score_skills.ts");
    });
  });

  describe("5. Kaizen K1 (Compact Output)", () => {
    const runCli = (args: string[]) =>
      Bun.spawnSync(["bun", SCRIPT_PATH, ...args], { cwd, stdout: "pipe", stderr: "pipe" });

    it("formatCompactReport on success emits a single ASCII line with expected literals", () => {
      const result = scoreSkills({ cwd });
      const report = formatCompactReport(result);
      expect(report).not.toContain("\n");
      expect(report).toContain("Global Score: 100 / 100 pts");
      expect(report).toContain("STATUS: CERTIFIED / MERGE READY");
      expect(report).toContain("[OK]");
      expect(report).not.toMatch(/(?:🎯|📊|🔍|⚠️|❌|✅)/u);
    });

    it("formatCompactReport on failure shows status, dimensions line, deductions, and diagnosis", () => {
      const result = scoreSkills({ cwd, slice: "nonexistent_slice" });
      const report = formatCompactReport(result);
      expect(report).toContain("STATUS: REVISION REQUIRED");
      expect(report).toContain("[FAIL]");
      expect(report).toContain("[-15 pts]");
      expect(report).toContain("sdd/unknown-slice");
      expect(report).toContain("tdd/missing-slice-suite");
      expect(report).toContain("Diagnosis:");
      expect(report).toContain("Suggestion:");
      expect(report).toContain(
        "Dimensions: SDD 0/25 | Structure 25/25 | TDD 10/25 | ODD 25/25 (use --verbose for full breakdown)",
      );
      expect(report).not.toContain("DIMENSION BREAKDOWN");
      expect(report).not.toContain("Contract Parity & Boundaries (SDD)");
      expect(report).not.toContain("Structural Quality & LoC Budgets");
    });

    it("formatCompactReport on failure reconciles visible deductions with the global score", () => {
      const result = scoreSkills({ cwd, slice: "nonexistent_slice" });
      const report = formatCompactReport(result);
      expect(result.score).toBe(60);
      expect(report).toContain("sdd/no-slice-route-validation");
      expect(report).toContain("Slice 'nonexistent_slice' has no routes to validate boundary schemas.");
      const visibleSum = result.deductions.reduce((acc, ded) => acc + ded.points, 0);
      expect(visibleSum).toBe(40);
      expect(100 - visibleSum).toBe(result.score);
      for (const ded of result.deductions) {
        expect(report).toContain(`- [-${ded.points} pts] [${ded.causeType}] [${ded.rule}]`);
      }
    });

    it("formatTerminalReport on failure uses a neutral dimension header without [OK]", () => {
      const result = scoreSkills({ cwd, slice: "nonexistent_slice" });
      const report = formatTerminalReport(result);
      expect(report).toContain("DIMENSION BREAKDOWN:");
      expect(report).not.toContain("[OK] DIMENSION BREAKDOWN:");
      expect(report).toContain("sdd/no-slice-route-validation");
      expect(report).not.toMatch(/(?:🎯|📊|🔍|⚠️|❌|✅)/u);
    });

    it("default CLI emits 1 compact line on success", () => {
      const proc = runCli([]);
      expect(proc.exitCode).toBe(0);
      const lines = proc.stdout.toString().trim().split(/\r?\n/);
      expect(lines.length).toBe(1);
      expect(lines[0]).toContain("Global Score: 100 / 100 pts");
      expect(lines[0]).toContain("STATUS: CERTIFIED / MERGE READY");
    });

    it("CLI with --verbose restores the detailed report without emojis", () => {
      const proc = runCli(["--verbose"]);
      expect(proc.exitCode).toBe(0);
      const out = proc.stdout.toString();
      expect(out).toContain("DIMENSION BREAKDOWN");
      expect(out).toContain("Contract Parity & Boundaries (SDD)");
      expect(out).toContain("Structural Quality & LoC Budgets");
      expect(out).toContain("N/A - Everything in Order");
      expect(out).not.toMatch(/(?:🎯|📊|🔍|⚠️|❌|✅)/u);
    });

    it("CLI with --json emits compact JSON on 1 line", () => {
      const proc = runCli(["--json"]);
      expect(proc.exitCode).toBe(0);
      const raw = proc.stdout.toString().trim();
      expect(raw).not.toContain("\n");
      const parsed = JSON.parse(raw);
      expect(parsed.score).toBe(100);
      expect(parsed.passed).toBe(true);
    });
  });
});
