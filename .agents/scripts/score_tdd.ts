import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkCanonicalTriad, maskStringsAndComments } from "../skills/test-craft/scripts/audit_test_suite";
import {
  addDed,
  escapeRegex,
  findFiles,
  relativePosix,
  toPosixPath,
  type Deduction,
  type DimensionScore,
} from "./score_shared";

const TEST_FILE_RE = /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs|cjs)$|_test\.(?:dart|go)$/i;
const TEST_ROOTS = ["src", "lib", "test", "tests", "cmd", "internal", "app"];

function sliceSegmentRegex(slice: string): RegExp {
  return new RegExp(`(?:^|/)features/${escapeRegex(slice)}(?:_test\\.[A-Za-z0-9]+|/|\\.)`, "i");
}

function hasSliceTest(slice: string, relPaths: string[]): boolean {
  const regex = sliceSegmentRegex(slice);
  return relPaths.some((rel) => regex.test(rel));
}

function hasDeepAssertions(content: string): boolean {
  const masked = maskStringsAndComments(content);
  return /\b(?:toEqual|toMatchObject|toStrictEqual)\s*\(|\bstatus(?:Code)?\s*\(|\bstatus\s*===|\bequals\s*\(|\bassert_eq!\s*\(|\bassert!\s*\(|\bt\.(?:Fatal|Error)f?\s*\(/i.test(
    masked,
  );
}

export function scoreTDD(cwd: string, slice?: string): { score: DimensionScore; deductions: Deduction[] } {
  const d: Deduction[] = [];
  const rel = (file: string) => relativePosix(cwd, file);
  const rootTests = TEST_ROOTS.flatMap((root) => findFiles(join(cwd, root), TEST_FILE_RE));
  const rustCandidates = TEST_ROOTS.flatMap((root) => findFiles(join(cwd, root), /\.rs$/i));
  const rustTests = rustCandidates.filter((file) => {
    try {
      const content = readFileSync(file, "utf-8");
      return /#\[(?:test|cfg\(test\))\]/.test(content);
    } catch {
      return false;
    }
  });
  const allTests = Array.from(new Set([...rootTests, ...rustTests]));

  if (allTests.length === 0) {
    return {
      score: {
        name: "Testing Craft & Anti-Flakiness (TDD)",
        maxScore: 25,
        score: 25,
        checks: [
          {
            name: "Full Slice Canonical Triad (Boundary, Happy Path, Edge Cases)",
            maxScore: 10,
            score: 10,
            details: "No slices or tests yet (Day-1 greenfield)",
          },
          {
            name: "Zero arbitrary timers and zero superficial or tautological assertions",
            maxScore: 10,
            score: 10,
            details: "0 suites audited",
          },
          {
            name: "Deep assertions (toEqual, toMatchObject, status codes)",
            maxScore: 5,
            score: 5,
            details: "Day-1 greenfield: no assertions to audit",
          },
        ],
      },
      deductions: d,
    };
  }

  const sliceTests = allTests.filter((f) => /(?:^|\/)features\//.test(toPosixPath(rel(f))));
  const sliceTestRels = sliceTests.map(rel);
  const tTests = slice ? sliceTests.filter((f) => sliceSegmentRegex(slice).test(toPosixPath(rel(f)))) : sliceTests;

  let c1Loss = 0;
  const known = new Set<string>();
  for (const root of [join(cwd, "src", "features"), join(cwd, "lib", "features")]) {
    if (!existsSync(root)) continue;
    try {
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) known.add(entry.name);
      }
    } catch {
      /* unreadable features dir */
    }
  }
  const evalSlices = slice ? [slice] : Array.from(known);
  for (const s of evalSlices) {
    if (!hasSliceTest(s, sliceTestRels)) {
      c1Loss += 10;
      addDed(
        d,
        "TDD",
        "tdd/missing-slice-suite",
        10,
        `Slice '${s}' has no co-located suite ([slice].test.ts / _test.dart).`,
        `Create tests for '${s}' covering the Canonical Triad.`,
        "Code Defect",
      );
    }
  }
  for (const tf of tTests) {
    for (const tv of checkCanonicalTriad(tf, readFileSync(tf, "utf-8"), true)) {
      c1Loss += 5;
      addDed(
        d,
        "TDD",
        "tdd/canonical-triad",
        5,
        tv.message,
        "Cover the Canonical Triad: Boundary, Happy Path, Edge Cases.",
        "Code Defect",
        tf,
      );
    }
  }
  const c1Score = Math.max(0, 10 - c1Loss);

  const flakiness = [
    { p: /\b(?:sleep|setTimeout|setInterval)\s*\(/, r: "anti-flakiness/timer", m: "Arbitrary timer detected" },
    { p: /\bFuture\.delayed\s*\(/, r: "anti-flakiness/dart-timer", m: "Arbitrary Future.delayed() detected" },
    {
      p: /\bexpect\s*\(\s*([a-zA-Z0-9_$]+)\s*\)\s*\.\s*(?:toBe|toEqual|toStrictEqual)\s*\(\s*\1\s*\)/,
      r: "anti-pattern/tautology",
      m: "Trivial tautological assertion",
    },
    {
      p: /\bexpect\s*\(\s*([a-zA-Z0-9_$]+)\s*,\s*equals\s*\(\s*\1\s*\)\s*\)/,
      r: "anti-pattern/dart-tautology",
      m: "Dart tautological assertion",
    },
    {
      p: /\.\s*(?:toBeDefined|toBeTruthy)\s*\(\s*\)/,
      r: "deep-assertions/superficial",
      m: "Superficial assertion (toBeDefined/toBeTruthy)",
    },
    {
      p: /\.\s*not\s*\.\s*(?:toBeNull|toBeUndefined)\s*\(\s*\)/,
      r: "deep-assertions/superficial-not",
      m: "Superficial assertion (not.toBeNull/Undefined)",
    },
  ];
  let c2Loss = 0;
  const auditTarget = slice ? allTests.filter((f) => sliceSegmentRegex(slice).test(toPosixPath(rel(f)))) : allTests;
  for (const tf of auditTarget) {
    const raw = readFileSync(tf, "utf-8"),
      masked = maskStringsAndComments(raw).split(/\r?\n/),
      orig = raw.split(/\r?\n/);
    for (let i = 0; i < masked.length; i++) {
      for (const fp of flakiness) {
        if (fp.p.test(masked[i])) {
          c2Loss += 3;
          addDed(
            d,
            "TDD",
            fp.r,
            3,
            `${fp.m} at L${i + 1}: '${(orig[i] ?? "").trim()}'.`,
            "Use deep assertions and remove timers.",
            "Code Defect",
            tf,
          );
        }
      }
    }
  }
  const c2Score = Math.max(0, 10 - c2Loss);

  const deepTargets = slice ? tTests : tTests.length > 0 ? tTests : allTests;
  const hasDeep = deepTargets.some((tf) => hasDeepAssertions(readFileSync(tf, "utf-8")));
  const c3Score = deepTargets.length > 0 && hasDeep ? 5 : 0;
  if (c3Score === 0) {
    addDed(
      d,
      "TDD",
      "tdd/deep-assertions",
      5,
      deepTargets.length === 0
        ? "No test suites to validate deep assertions."
        : "No deep assertions (toEqual/toMatchObject/status) in suites.",
      "Validate full payloads with deep assertions.",
      "Code Defect",
    );
  }

  return {
    score: {
      name: "Testing Craft & Anti-Flakiness (TDD)",
      maxScore: 25,
      score: c1Score + c2Score + c3Score,
      checks: [
        {
          name: "Full Slice Canonical Triad (Boundary, Happy Path, Edge Cases)",
          maxScore: 10,
          score: c1Score,
          details: `${tTests.length} slice suites audited`,
        },
        {
          name: "Zero arbitrary timers and zero superficial or tautological assertions",
          maxScore: 10,
          score: c2Score,
          details: `${auditTarget.length} suites audited`,
        },
        {
          name: "Deep assertions (toEqual, toMatchObject, status codes)",
          maxScore: 5,
          score: c3Score,
          details: hasDeep ? "Deep assertions detected" : "None detected",
        },
      ],
    },
    deductions: d,
  };
}
