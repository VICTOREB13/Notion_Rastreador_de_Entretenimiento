import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { findLooseZodSchemas, scoreODD, scoreSDD, scoreSkills, scoreStructural } from "./score_skills";

const OVERVIEW = `---
title: Visión General
tipo: overview
fecha: 2026-12-16
tags: [overview]
---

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

const API_SPEC = `---
title: API
tipo: api_spec
---

## Modelos

Widget

## Endpoints

- **GET /api/widgets**
`;

const ROUTE = `const WidgetSchema = z.object({ id: z.string() }).strict();
app.get("/api/widgets", (c) => {
  const parsed = WidgetSchema.safeParse(c.req.query());
  return c.json(parsed);
});
`;

const SCHEMA = `export const WidgetSchema = z.object({ id: z.string(), offset: z.number() }).strict();
`;

const SLICE_TEST = `import { describe, expect, it } from "bun:test";
describe("Widget slice", () => {
  it("boundary schema", () => {
    const schema = WidgetSchema;
    expect(schema.safeParse({ id: "w1" }).success).toBe(true);
  });
  it("happy path", () => {
    const result = { status: 200, success: true };
    expect(result).toEqual({ status: 200, success: true });
  });
  it("edge invariants", () => {
    const err = { status: 404, offset: 0 };
    expect(err).toEqual({ status: 404, offset: 0 });
  });
});
`;

function makeRepo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "score-reg-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
  return root;
}

function baseFiles(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    "artifacts/project_overview.md": OVERVIEW,
    "artifacts/architecture/architecture.md": ARCH,
    "artifacts/CHANGELOG.md": CHANGELOG,
    "artifacts/architecture/api_spec.md": API_SPEC,
    "src/features/widget/widget.route.ts": ROUTE,
    "src/features/widget/widget.schema.ts": SCHEMA,
    "src/features/widget/widget.test.ts": SLICE_TEST,
    ...overrides,
  };
}

function heavyHtml(count = 1400): string {
  return `<main>${"<div>x</div>".repeat(count)}</main>`;
}

describe("score rubric & scanner regressions", () => {
  it("scans scoreSDD(cwd) against the provided cwd fixture instead of process.cwd()", () => {
    const tmp = makeRepo({
      "artifacts/architecture/api_spec.md": "- **GET /api/widgets**\n",
      "src/features/widget/widget.route.ts": `export function validateWidget(input: unknown) { return input; }\napp.get("/api/widgets", () => validateWidget({}));\n`,
      "src/features/widget/widget.schema.ts": `export function schema() { return {}; }\n`,
    });
    try {
      const res = scoreSDD(tmp);
      expect(res.deductions.some((d) => d.rule === "sdd/boundary-validation")).toBe(true);
      expect(res.deductions.some((d) => d.rule === "sdd/missing-strict-schema")).toBe(true);
      expect(res.deductions.every((d) => !d.file || d.file.startsWith(tmp))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("accepts Zod v4 strictObject and fluent strict chains, rejects strictish()", () => {
    expect(findLooseZodSchemas(`const s = z.strictObject({ id: z.string() });`)).toBe(0);
    expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).describe("dto").strict();`)).toBe(0);
    expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).extend({ n: z.number() }).strict();`)).toBe(0);
    expect(findLooseZodSchemas(`const s = z.object({ id: z.string() }).strictish();`)).toBe(1);

    const tmp = makeRepo(baseFiles());
    try {
      writeFileSync(
        join(tmp, "src/features/widget/widget.schema.ts"),
        `export const WidgetSchema = z.strictObject({ id: z.string() });\n`,
        "utf-8",
      );
      expect(scoreSDD(tmp).score.score).toBe(25);

      writeFileSync(
        join(tmp, "src/features/widget/widget.schema.ts"),
        `export const WidgetSchema = z.object({ id: z.string() }).describe("widget").strict();\n`,
        "utf-8",
      );
      expect(scoreSDD(tmp).score.score).toBe(25);

      writeFileSync(
        join(tmp, "src/features/widget/widget.schema.ts"),
        `export const WidgetSchema = z.object({ id: z.string() }).extend({ n: z.number() }).strict();\n`,
        "utf-8",
      );
      expect(scoreSDD(tmp).score.score).toBe(25);

      writeFileSync(
        join(tmp, "src/features/widget/widget.schema.ts"),
        `export const WidgetSchema = z.object({ id: z.string() }).strictish();\n`,
        "utf-8",
      );
      const loose = scoreSDD(tmp);
      expect(loose.deductions.some((d) => d.rule === "sdd/loose-zod-schema")).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("accepts safeParse, zValidator and .parse while rejecting JSON/Date/path.parse as validation", () => {
    const tmp = makeRepo(baseFiles());
    const routePath = join(tmp, "src/features/widget/widget.route.ts");
    try {
      writeFileSync(
        routePath,
        `app.get("/api/widgets", (c) => {\n  const x = JSON.parse(c.req.query("x"));\n  const d = Date.parse("2026-01-01");\n  const p = path.parse("/a");\n  return c.json({ x, d, p });\n});\n`,
        "utf-8",
      );
      const falsePositive = scoreSDD(tmp);
      expect(falsePositive.deductions.some((d) => d.rule === "sdd/boundary-validation")).toBe(true);

      const acceptedRoutes = [
        `app.get("/api/widgets", (c) => { const parsed = WidgetSchema.safeParse(c.req.query()); return c.json(parsed); });\n`,
        `app.get("/api/widgets", zValidator("query", WidgetSchema), (c) => c.json({}));\n`,
        `app.get("/api/widgets", (c) => { const parsed = WidgetSchema.parse(c.req.query()); return c.json(parsed); });\n`,
      ];
      for (const code of acceptedRoutes) {
        writeFileSync(routePath, code, "utf-8");
        const res = scoreSDD(tmp);
        expect(res.deductions.some((d) => d.rule === "sdd/boundary-validation")).toBe(false);
        expect(res.score.score).toBe(25);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("ignores _workspace heavy HTML but scans distributed-app HTML and hard-fails dom/fatal-limit", () => {
    const ignored = makeRepo(baseFiles({ "_workspace/report.html": heavyHtml() }));
    try {
      const structural = scoreStructural(ignored);
      expect(structural.score.score).toBe(25);
      expect(structural.deductions.some((d) => d.rule === "dom/fatal-limit")).toBe(false);
    } finally {
      rmSync(ignored, { recursive: true, force: true });
    }

    const heavy = makeRepo(baseFiles({ "distributed-app/heavy.html": heavyHtml() }));
    try {
      const structural = scoreStructural(heavy);
      expect(structural.score.score).toBe(15);
      const fatal = structural.deductions.find((d) => d.rule === "dom/fatal-limit");
      expect(fatal).toBeDefined();
      expect(fatal?.file?.replace(/\\/g, "/")).toContain("distributed-app/heavy.html");

      const result = scoreSkills({ cwd: heavy });
      expect(result.score).toBe(90);
      expect(result.passed).toBe(false);
      expect(result.status).toBe("STATUS: REVISION REQUIRED");
      expect(result.diagnosis.type).toBe("Code Defect");
      expect(result.diagnosis.summary).toContain("Fatal DOM budget");
    } finally {
      rmSync(heavy, { recursive: true, force: true });
    }
  });

  it("allows JSX expressions and comments in scoreODD while flagging real slop", () => {
    const clean = makeRepo(
      baseFiles({
        "src/ui/View.tsx": [
          "export function View({ count, isReady, items }: Props) {",
          "  return (",
          "    <section>",
          "      {/* <h1>Commented Heading That Is Way Too Long Here</h1> */}",
          "      {/* solución integral revolucionario */}",
          "      <button onClick={(e) => handleSave(e, true, extra)}>Guardar</button>",
          "      <button disabled={count > 0 && isReady}>Enviar</button>",
          '      <h2>{items.length > 0 ? "Lista" : "Vacío"}</h2>',
          "    </section>",
          "  );",
          "}",
        ].join("\n"),
      }),
    );
    try {
      const odd = scoreODD(clean);
      expect(odd.score.score).toBe(25);
      expect(odd.deductions).toEqual([]);
    } finally {
      rmSync(clean, { recursive: true, force: true });
    }

    const slop = makeRepo(
      baseFiles({
        "src/ui/Slop.tsx": [
          "export function Slop() {",
          "  return (",
          "    <section>",
          "      <h1>Título Demasiado Largo Para Esta Cabecera</h1>",
          "      <p>Nuestra solución integral y revolucionario enfoque</p>",
          "      <button>Haga clic aquí para continuar ahora</button>",
          "    </section>",
          "  );",
          "}",
        ].join("\n"),
      }),
    );
    try {
      const odd = scoreODD(slop);
      expect(odd.score.score).toBeLessThan(25);
      const rules = odd.deductions.map((d) => d.rule);
      expect(rules).toContain("odd/anti-slop-buzzword");
      expect(rules).toContain("odd/anti-slop-heading");
      expect(rules).toContain("odd/anti-slop-button");
    } finally {
      rmSync(slop, { recursive: true, force: true });
    }
  });
});
