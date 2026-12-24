import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  auditTestContent,
  auditTestFile,
  auditTestSuite,
  checkCanonicalTriad,
  formatAuditReport,
  maskStringsAndComments,
  type TestSuiteAuditReport,
} from "./audit_test_suite";

const WARNING_REPORT: TestSuiteAuditReport = {
  valid: true,
  filesAudited: 1,
  totalViolations: 1,
  errorsCount: 0,
  warningsCount: 1,
  results: [
    {
      file: "test/sup.test.ts",
      lineCount: 10,
      valid: true,
      violations: [
        {
          file: "test/sup.test.ts",
          line: 5,
          rule: "deep-assertions/superficial-defined",
          message: "Superficial assertion 'toBeDefined()'. Validate with toEqual or toMatchObject.",
          severity: "warning",
          snippet: "expect(res).toBeDefined();",
        },
      ],
    },
  ],
};

const ERROR_REPORT: TestSuiteAuditReport = {
  valid: false,
  filesAudited: 1,
  totalViolations: 1,
  errorsCount: 1,
  warningsCount: 0,
  results: [
    {
      file: "test/flaky.test.ts",
      lineCount: 10,
      valid: false,
      violations: [
        {
          file: "test/flaky.test.ts",
          line: 4,
          rule: "anti-flakiness/timer",
          message: "Arbitrary timer use prohibited (sleep, setTimeout, setInterval).",
          severity: "error",
          snippet: "await sleep(500);",
        },
      ],
    },
  ],
};

const AUDIT_SCRIPT = join(import.meta.dir, "audit_test_suite.ts");

function canonicalSliceTest(): string {
  return [
    'import { describe, expect, it } from "bun:test";',
    'import { userSchema } from "./user.schema";',
    "",
    'describe("Vertical Slice: user", () => {',
    '  it("validates boundary schema and rejects invalid payload", () => {',
    "    const schema = userSchema;",
    '    const parsed = schema.safeParse({ id: "1", offset: 0 });',
    "    expect(parsed.success).toBe(true);",
    '    expect(parsed.data).toEqual({ id: "1", offset: 0 });',
    "  });",
    '  it("returns happy path payload with 200", () => {',
    '    const result = { status: 200, success: true, data: { id: "1" } };',
    '    expect(result).toEqual({ status: 200, success: true, data: { id: "1" } });',
    "  });",
    '  it("handles invariants edge duplicates and 404", () => {',
    '    const err = { status: 404, code: "not_found", limit: 10 };',
    '    expect(err).toEqual({ status: 404, code: "not_found", limit: 10 });',
    "  });",
    "});",
  ].join("\n");
}

function makeFixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "test-craft-audit-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
  return root;
}

describe("audit_test_suite.ts (Test Craft Linter)", () => {
  it("passes canonical valid test content with a full Triad", () => {
    const result = auditTestContent("features/user/user.test.ts", canonicalSliceTest(), { checkTriad: true });
    expect(result.valid).toBe(true);
    expect(result.violations.filter((v) => v.severity === "error")).toHaveLength(0);
    expect(result.violations.filter((v) => v.rule === "structure/triad-incomplete")).toHaveLength(0);
  });

  it("detects flakiness anti-patterns with sleep(), setTimeout(), and Dart timers", () => {
    const flakinessContent = [
      'import { describe, expect, it } from "bun:test";',
      'describe("Flaky Suite", () => {',
      '  it("usa sleep arbitrario", async () => {',
      "    await sleep(500);",
      '    expect("val").toBe("val");',
      "  });",
      '  it("usa setTimeout", () => {',
      "    setTimeout(() => {}, 100);",
      "    expect(1).toBe(2 - 1);",
      "  });",
      '  it("usa Future.delayed de Dart", () => {',
      "    Future.delayed(const Duration(seconds: 1));",
      "    expect(true).toBe(!false);",
      "  });",
      "});",
    ].join("\n");

    const result = auditTestContent("test/flaky.test.ts", flakinessContent);
    expect(result.valid).toBe(false);

    const flakinessErrors = result.violations.filter((v) => v.rule.startsWith("anti-flakiness"));
    expect(flakinessErrors.length).toBe(3);
    expect(flakinessErrors.some((e) => e.rule === "anti-flakiness/dart-timer")).toBe(true);
  });

  it("string masking prevents false positives in titles and comments", () => {
    const titleWithTimer = [
      'import { describe, expect, it } from "bun:test";',
      'describe("String Masking Protection", () => {',
      '  it("detecta sleep() y setTimeout() sin disparar falsos positivos", () => {',
      '    const log = "sleep(500) was triggered";',
      "    // Comentario con setTimeout(100) y sleep(200)",
      '    expect(log).toBe("sleep(500) was triggered");',
      "  });",
      "});",
    ].join("\n");

    const masked = maskStringsAndComments(titleWithTimer);
    expect(masked).not.toContain("sleep(500)");
    expect(masked).not.toContain("setTimeout(100)");

    const result = auditTestContent("test/masked.test.ts", titleWithTimer);
    expect(result.valid).toBe(true);
    expect(result.violations.filter((v) => v.severity === "error")).toHaveLength(0);
  });

  it("detects excess LoC distinguishing slices (<300) from general suites (<500)", () => {
    const sliceLines = Array.from({ length: 305 }, (_, i) => `// Line ${i + 1}`);
    sliceLines.push('it("test", () => { expect(1).toBe(2 - 1); });');
    const sliceResult = auditTestContent("features/auth/auth.test.ts", sliceLines.join("\n"));
    expect(sliceResult.valid).toBe(false);
    expect(sliceResult.violations.some((v) => v.rule === "structure/loc-budget")).toBe(true);

    const generalLines = Array.from({ length: 350 }, (_, i) => `// Line ${i + 1}`);
    generalLines.push('it("general", () => { expect(1).toBe(2 - 1); });');
    const generalResult = auditTestContent("tests/integration.test.ts", generalLines.join("\n"));
    expect(generalResult.valid).toBe(true);
  });

  it("detects superficial assertions and multiline chains", () => {
    const superficialContent = [
      'import { describe, expect, it } from "bun:test";',
      'describe("Superficial Assertions", () => {',
      '  it("usa aserciones superficiales prohibidas", () => {',
      '    const res = { foo: "bar" };',
      "    expect(res).toBeDefined();",
      "    expect(res).toBeTruthy();",
      "    expect(res)",
      "      .not.toBeNull();",
      "    expect(res).not.toBeUndefined();",
      "  });",
      "});",
    ].join("\n");

    const warnResult = auditTestContent("test/sup.test.ts", superficialContent, { strict: false });
    expect(warnResult.valid).toBe(true);
    expect(warnResult.violations.length).toBe(4);

    const strictResult = auditTestContent("test/sup.test.ts", superficialContent, { strict: true });
    expect(strictResult.valid).toBe(false);
    expect(strictResult.violations.every((v) => v.severity === "error")).toBe(true);
  });

  it("detects empty or assertion-less test blocks in TypeScript and Dart", () => {
    const emptyContent = [
      'import { describe, expect, it } from "bun:test";',
      'describe("Empty & Missing Assertions", () => {',
      '  it("esta vacio", () => {',
      "  });",
      '  it("no tiene aserciones", () => {',
      "    const a = 1 + 2;",
      "  });",
      '  test("dart vacio", () {',
      "  });",
      '  testWidgets("flutter vacio", (tester) async {',
      "  });",
      "});",
    ].join("\n");

    const result = auditTestContent("test/empty.test.ts", emptyContent);
    expect(result.valid).toBe(false);

    const emptyViolations = result.violations.filter((v) => v.rule === "structure/empty-test");
    expect(emptyViolations.length).toBe(3);

    const missingViolations = result.violations.filter((v) => v.rule === "structure/missing-assertion");
    expect(missingViolations.length).toBe(1);
  });

  it("recognizes custom assertion helpers as valid", () => {
    const helperContent = [
      'import { describe, it } from "bun:test";',
      'describe("Custom Assertion Helpers", () => {',
      '  it("usa helper assertCustomPayload", () => {',
      '    assertCustomPayload({ id: "1" });',
      "  });",
      '  it("usa helper verifyContractState", () => {',
      '    verifyContractState("ok");',
      "  });",
      "});",
    ].join("\n");

    const result = auditTestContent("test/helper.test.ts", helperContent);
    expect(result.valid).toBe(true);
    expect(result.violations.filter((v) => v.rule === "structure/missing-assertion")).toHaveLength(0);
  });

  it("detects tautological assertions in TypeScript and Dart", () => {
    const tautologyContent = [
      'import { describe, expect, it } from "bun:test";',
      'describe("Tautology", () => {',
      '  it("aserta tautologia ts", () => {',
      "    expect(true).toBe(true);",
      "    expect(1).toEqual(1);",
      "  });",
      '  test("aserta tautologia dart", () {',
      "    expect(status, equals(status));",
      "  });",
      "});",
    ].join("\n");

    const result = auditTestContent("test/tautology.test.ts", tautologyContent);
    expect(result.valid).toBe(false);

    const tautologyViolations = result.violations.filter((v) => v.rule.includes("tautology"));
    expect(tautologyViolations.length).toBe(3);
  });

  it("evaluates Canonical Triad completeness in vertical slices", () => {
    const incompleteSlice = [
      'describe("Vertical Slice: incomplete", () => {',
      '  it("solo flujo feliz", () => {',
      "    expect(true).not.toBe(false);",
      "  });",
      "});",
    ].join("\n");

    const violations = checkCanonicalTriad("features/incomplete/incomplete.test.ts", incompleteSlice);
    expect(violations.length).toBe(1);
    expect(violations[0].rule).toBe("structure/triad-incomplete");
    expect(violations[0].message).toContain("Boundary/Schema");
  });

  it("audits an existing slice file from a hermetic fixture with no errors or warnings", () => {
    const tmp = makeFixture({ "features/resource/resource.test.ts": canonicalSliceTest() });
    try {
      const file = join(tmp, "features", "resource", "resource.test.ts");
      const result = auditTestFile(file, { checkTriad: true });
      expect(result.valid).toBe(true);
      expect(result.violations.filter((v) => v.severity === "error")).toHaveLength(0);
      expect(result.lineCount).toBeLessThan(300);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("runs CLI audit with --json flag returning code 0", () => {
    const tmp = makeFixture({ "src/features/resource/resource.test.ts": canonicalSliceTest() });
    try {
      const target = join(tmp, "src", "features", "resource", "resource.test.ts");
      const proc = Bun.spawnSync(["bun", AUDIT_SCRIPT, target, "--json"], {
        cwd: tmp,
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(0);
      const parsed = JSON.parse(proc.stdout.toString());
      expect(parsed.valid).toBe(true);
      expect(parsed.filesAudited).toBe(1);
      expect(parsed.errorsCount).toBe(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("audits the full suite fixture with auditTestSuite", () => {
    const tmp = makeFixture({ "src/features/resource/resource.test.ts": canonicalSliceTest() });
    try {
      const report = auditTestSuite([join(tmp, "src", "features")], { checkTriad: true });
      expect(report.valid).toBe(true);
      expect(report.filesAudited).toBe(1);
      expect(report.errorsCount).toBe(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("formatAuditReport prints a single summary line for PASS without warnings", () => {
    const cleanReport: TestSuiteAuditReport = {
      valid: true,
      filesAudited: 2,
      totalViolations: 0,
      errorsCount: 0,
      warningsCount: 0,
      results: [{ file: "test/a.test.ts", lineCount: 12, valid: true, violations: [] }],
    };

    const output = formatAuditReport(cleanReport);
    expect(output).toBe("[OK] Test Craft: PASS (2 files, 0 errors, 0 warnings)");
    expect(output.split("\n")).toHaveLength(1);
  });

  it("formatAuditReport shows [WARN] lines and snippets for PASS with warnings", () => {
    const output = formatAuditReport(WARNING_REPORT);
    expect(output).toContain("[OK] Test Craft: PASS (1 files, 0 errors, 1 warnings)");
    expect(output).toContain("[WARN] test/sup.test.ts:L5 [deep-assertions/superficial-defined]");
    expect(output).toContain("Snippet: expect(res).toBeDefined();");
  });

  it("formatAuditReport shows [FAIL] lines and snippets for FAIL reports", () => {
    const output = formatAuditReport(ERROR_REPORT);
    expect(output).toContain("[FAIL] Test Craft: FAIL (1 files, 1 errors, 0 warnings)");
    expect(output).toContain("[FAIL] test/flaky.test.ts:L4 [anti-flakiness/timer]");
    expect(output).toContain("Snippet: await sleep(500);");
  });

  it("formatAuditReport renders the verbose header and annotated details", () => {
    const output = formatAuditReport(WARNING_REPORT, true);
    expect(output).toContain("=== TEST SUITE AUDIT (TEST CRAFT) ===");
    expect(output).toContain("Verdict: PASS");
    expect(output).toContain("[WARN] L5 [deep-assertions/superficial-defined]");
    expect(output).toContain("Snippet: expect(res).toBeDefined();");
  });

  it("runs CLI audit with --verbose flag returning code 0", () => {
    const tmp = makeFixture({ "src/features/resource/resource.test.ts": canonicalSliceTest() });
    try {
      const target = join(tmp, "src", "features", "resource", "resource.test.ts");
      const proc = Bun.spawnSync(["bun", AUDIT_SCRIPT, target, "--verbose"], {
        cwd: tmp,
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(0);
      const output = proc.stdout.toString();
      expect(output).toContain("=== TEST SUITE AUDIT (TEST CRAFT) ===");
      expect(output).toContain("Files audited: 1");
      expect(output).toContain("Verdict: PASS");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("defaults triad audit for slices and enforces it on non-slices only with --triad", () => {
    const tmpDir = makeFixture({});
    try {
      const sliceDir = join(tmpDir, "features", "demo");
      const miscDir = join(tmpDir, "misc");
      mkdirSync(sliceDir, { recursive: true });
      mkdirSync(miscDir, { recursive: true });

      const content = [
        'import { describe, expect, it } from "bun:test";',
        'describe("Demo suite", () => {',
        '  it("adds two numbers", () => {',
        "    expect(1 + 1).toBe(2);",
        "  });",
        "});",
      ].join("\n");
      const sliceFile = join(sliceDir, "demo.test.ts");
      const nonSliceFile = join(miscDir, "helper.test.ts");
      writeFileSync(sliceFile, content);
      writeFileSync(nonSliceFile, content);

      const runAudit = (...args: string[]) => {
        const proc = Bun.spawnSync(["bun", AUDIT_SCRIPT, ...args], {
          cwd: tmpDir,
          stdout: "pipe",
          stderr: "pipe",
        });
        expect(proc.exitCode).toBe(0);
        const parsed = JSON.parse(proc.stdout.toString());
        expect(parsed.valid).toBe(true);
        return parsed;
      };

      const sliceReport = runAudit(sliceFile, "--json");
      expect(
        sliceReport.results[0].violations.some((v: { rule: string }) => v.rule === "structure/triad-incomplete"),
      ).toBe(true);

      const defaultNonSliceReport = runAudit(nonSliceFile, "--json");
      expect(
        defaultNonSliceReport.results[0].violations.some(
          (v: { rule: string }) => v.rule === "structure/triad-incomplete",
        ),
      ).toBe(false);

      const forcedNonSliceReport = runAudit(nonSliceFile, "--triad", "--json");
      expect(
        forcedNonSliceReport.results[0].violations.some(
          (v: { rule: string }) => v.rule === "structure/triad-incomplete",
        ),
      ).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("runs CLI audit with --help and -h flags returning code 0", () => {
    const usage =
      "Usage: bun .agents/skills/test-craft/scripts/audit_test_suite.ts [targets...] [--json] [--strict] [--triad] [--verbose] [--max-lines <n>] [--help]";
    for (const flag of ["--help", "-h"]) {
      const proc = Bun.spawnSync(["bun", AUDIT_SCRIPT, flag], {
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(0);
      expect(proc.stdout.toString().trim()).toBe(usage);
    }
  });
});
