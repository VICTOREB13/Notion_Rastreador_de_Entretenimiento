import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { collectSpecFiles, lintContracts } from "./lint_contracts";
import { addDed, findFiles, hasPathSegment, relativePosix, type Deduction, type DimensionScore } from "./score_shared";
import { findLooseZodSchemas, hasBoundaryValidation, hasStrictSchema } from "./score_zod";

const ROUTE_FILE_RE = /^(?:route\.[jt]s|.+\.(?:route|controller)\.[jt]s)$/i;
const SCHEMA_FILE_RE = /\.schema\.[jt]s$/i;
const SDD_ROOTS = ["src", "app", "lib"];

function collectInRoots(cwd: string, roots: string[], pattern: RegExp): string[] {
  return roots.flatMap((root) => findFiles(join(cwd, root), pattern));
}

export function scoreSDD(cwd: string, slice?: string): { score: DimensionScore; deductions: Deduction[] } {
  const d: Deduction[] = [];
  const spec = join(cwd, "artifacts", "architecture", "api_spec.md");
  const rf = collectInRoots(cwd, SDD_ROOTS, ROUTE_FILE_RE);
  const sf = collectInRoots(cwd, SDD_ROOTS, SCHEMA_FILE_RE);
  if (!slice && collectSpecFiles(spec).length === 0 && rf.length === 0) {
    return {
      score: {
        name: "Contract Parity & Boundaries (SDD)",
        maxScore: 25,
        score: 25,
        checks: [
          {
            name: "0 orphan endpoints or undocumented contracts",
            maxScore: 15,
            score: 15,
            details: "No HTTP/RPC API (SDD organically omitted)",
          },
          {
            name: "Boundary validation with Zod/schema .strict() in routes",
            maxScore: 10,
            score: 10,
            details: `${sf.length} local schemas audited`,
          },
        ],
      },
      deductions: d,
    };
  }
  let c1Loss = 0;
  if (slice) {
    const specFiles = collectSpecFiles(spec);
    const hasSpec = specFiles.some((f) => readFileSync(f, "utf-8").includes(`Vertical Slice: ${slice}`));
    const hasDir = existsSync(join(cwd, "src", "features", slice)) || existsSync(join(cwd, "features", slice));
    if (!hasSpec && !hasDir) {
      c1Loss += 15;
      addDed(
        d,
        "SDD",
        "sdd/unknown-slice",
        15,
        `Slice '${slice}' not found in features/ or spec.`,
        "Implement slice or document it in api_spec.md.",
        "Code Defect",
      );
    }
  }
  const lr = lintContracts({ cwd, slice, specFile: spec, allowEmpty: true });
  for (const m of lr.missing) {
    c1Loss += 5;
    addDed(
      d,
      "SDD",
      "sdd/missing-contract",
      5,
      `Contract '${m}' has no implementation.`,
      "Implement endpoint in slice.",
      "Code Defect",
    );
  }
  for (const o of lr.orphans) {
    c1Loss += 5;
    addDed(
      d,
      "SDD",
      "sdd/orphan-endpoint",
      5,
      `Endpoint '${o}' is orphan without a spec contract.`,
      "Document it in api_spec.md.",
      "Infra/Config Defect",
    );
  }
  const c1Score = Math.max(0, 15 - c1Loss);

  const rel = (file: string) => relativePosix(cwd, file);
  const tRoutes = slice ? rf.filter((f) => hasPathSegment(rel(f), slice)) : rf;
  const tSchemas = slice ? sf.filter((f) => hasPathSegment(rel(f), slice)) : sf;
  let c2Loss = 0;
  for (const r of tRoutes) {
    const c = readFileSync(r, "utf-8");
    if (!hasBoundaryValidation(c)) {
      c2Loss += 5;
      addDed(
        d,
        "SDD",
        "sdd/boundary-validation",
        5,
        `Route '${r}' lacks real validation (safeParse/parse/zValidator).`,
        "Validate with Zod .strict() + safeParse/zValidator.",
        "Code Defect",
        r,
      );
    }
    const loose = findLooseZodSchemas(c);
    if (loose > 0) {
      c2Loss += 5;
      addDed(
        d,
        "SDD",
        "sdd/loose-zod-schema",
        5,
        `Route '${r}' has ${loose} schema(s) without .strict().`,
        "Chain .strict() on z.object().",
        "Code Defect",
        r,
      );
    }
  }
  let strictCount = 0;
  for (const s of tSchemas) {
    const sc = readFileSync(s, "utf-8");
    if (hasStrictSchema(sc)) strictCount++;
    const loose = findLooseZodSchemas(sc);
    if (loose > 0) {
      c2Loss += 5;
      addDed(
        d,
        "SDD",
        "sdd/loose-zod-schema",
        5,
        `Schema '${s}' has ${loose} z.object() without .strict().`,
        "Chain .strict().",
        "Code Defect",
        s,
      );
    }
  }
  if (
    tRoutes.length > 0 &&
    tSchemas.length > 0 &&
    strictCount === 0 &&
    !tRoutes.some((r) => hasStrictSchema(readFileSync(r, "utf-8")))
  ) {
    c2Loss += 5;
    addDed(
      d,
      "SDD",
      "sdd/missing-strict-schema",
      5,
      "Routes and schemas lack Zod '.strict()' validation.",
      "Define schemas with z.object(...).strict().",
      "Code Defect",
    );
  }
  let c2Score: number;
  if (tRoutes.length === 0 && !slice) {
    c2Score = 10;
  } else if (tRoutes.length === 0 && slice) {
    if (c1Loss > 0) {
      addDed(
        d,
        "SDD",
        "sdd/no-slice-route-validation",
        10,
        `Slice '${slice}' has no routes to validate boundary schemas.`,
        "Implement slice routes with Zod .strict() validation.",
        "Code Defect",
      );
      c2Score = 0;
    } else {
      c2Score = 10;
    }
  } else {
    c2Score = Math.max(0, 10 - c2Loss);
  }

  return {
    score: {
      name: "Contract Parity & Boundaries (SDD)",
      maxScore: 25,
      score: c1Score + c2Score,
      checks: [
        {
          name: "0 orphan endpoints or undocumented contracts",
          maxScore: 15,
          score: c1Score,
          details: `${lr.contracts.length} contracts, ${lr.missing.length} missing, ${lr.orphans.length} orphans`,
        },
        {
          name: "Boundary validation with Zod/schema .strict() in routes",
          maxScore: 10,
          score: c2Score,
          details: `${tRoutes.length} routes, ${tSchemas.length} schemas audited`,
        },
      ],
    },
    deductions: d,
  };
}
