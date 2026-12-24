import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { auditTestContent, checkCanonicalTriad, isSliceTest, maskStringsAndComments } from "./audit_test_suite";

const AUDIT_SCRIPT = join(import.meta.dir, "audit_test_suite.ts");

const DART_SLICE_TEST = `import 'package:flutter_test/flutter_test.dart';

void main() {
  test('boundary schema validation', () {
    const schema = 'strict';
    expect(schema, 'strict');
    const status = 200;
    expect(status, equals(200));
    const offset = 0;
    expect(offset, equals(0));
  });
}
`;

function makeFixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "test-craft-reg-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
  return root;
}

describe("audit_test_suite.ts regressions", () => {
  it("masks regex literals containing quotes and Dart raw strings without breaking scanning", () => {
    const regexContent = "const r = /don't/; expect(1 + 1).toBe(2);";
    const maskedRegex = maskStringsAndComments(regexContent);
    expect(maskedRegex).not.toContain("don't");
    expect(maskedRegex).toContain("expect(1 + 1).toBe(2)");
    expect(auditTestContent("test/regex.test.ts", regexContent).valid).toBe(true);

    const dartRaw = String.raw`final p = r'C:\path\'; expect(1, 1);`;
    const maskedDart = maskStringsAndComments(dartRaw);
    expect(maskedDart).not.toContain("path");
    expect(maskedDart).toContain("expect(1, 1)");

    const escaped = "const r = /[a/b]\\/x/; expect(1 + 1).toBe(2);";
    const maskedEscaped = maskStringsAndComments(escaped);
    expect(maskedEscaped).not.toContain("a/b");
    expect(maskedEscaped).toContain("expect(1 + 1).toBe(2)");
  });

  it("flags a commented-out assertion as missing-assertion instead of passing", () => {
    const content = [
      'import { describe, it } from "bun:test";',
      'describe("Commented assertion", () => {',
      '  it("only comments", () => {',
      "    // expect(1).toBe(1);",
      "  });",
      "});",
    ].join("\n");
    const result = auditTestContent("test/commented.test.ts", content);
    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.rule === "structure/missing-assertion")).toBe(true);
    expect(result.violations.some((v) => v.rule === "structure/empty-test")).toBe(false);
  });

  it("flags an empty test body as empty-test and allows TS return-type arrow tests", () => {
    const emptyContent = ['it("empty", () => {', "});"].join("\n");
    const emptyResult = auditTestContent("test/empty.test.ts", emptyContent);
    expect(emptyResult.violations.some((v) => v.rule === "structure/empty-test")).toBe(true);

    const typedArrow = [
      'import { describe, expect, it } from "bun:test";',
      'describe("Typed arrow", () => {',
      '  it("returns void", (): void => {',
      "    expect(1 + 1).toBe(2);",
      "  });",
      '  it("async typed", async (): Promise<void> => {',
      "    expect([1]).toEqual([1]);",
      "  });",
      "});",
    ].join("\n");
    const typedResult = auditTestContent("test/typed.test.ts", typedArrow);
    expect(typedResult.valid).toBe(true);
    expect(typedResult.violations.some((v) => v.rule === "structure/missing-assertion")).toBe(false);
  });

  it("rejects vacuous triad keywords inside identifiers and 4040", () => {
    const content = [
      "const readToken = 1;",
      'const createdAt = "2024";',
      "const port = 4040;",
      "expect(readToken).toBe(port);",
      'expect(createdAt).toBe("x");',
    ].join("\n");
    const violations = checkCanonicalTriad("features/auth/auth.test.ts", content);
    expect(violations.length).toBe(1);
    expect(violations[0].rule).toBe("structure/triad-incomplete");
    expect(violations[0].message).toContain("Boundary/Schema");
    expect(violations[0].message).toContain("Business Happy Path");
    expect(violations[0].message).toContain("Domain Invariants & Edge Cases");
  });

  it("recognizes Dart nested slice test paths and TS slice paths", () => {
    expect(isSliceTest("test/features/auth/auth_test.dart")).toBe(true);
    expect(isSliceTest("lib/features/auth/auth_test.dart")).toBe(true);
    expect(isSliceTest("test/features/auth_test.dart")).toBe(true);
    expect(isSliceTest("features/auth/auth.test.ts")).toBe(true);
    expect(isSliceTest("features/auth/__tests__/auth.test.tsx")).toBe(true);
    expect(isSliceTest("test/auth_test.dart")).toBe(false);
    expect(isSliceTest("src/auth.test.ts")).toBe(false);
  });

  it("discovers Flutter slice tests via CLI defaults from the fixture cwd", () => {
    const tmp = makeFixture({ "lib/features/auth/auth_test.dart": DART_SLICE_TEST });
    try {
      const proc = Bun.spawnSync(["bun", AUDIT_SCRIPT, "--json"], {
        cwd: tmp,
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(0);
      const parsed = JSON.parse(proc.stdout.toString());
      expect(parsed.valid).toBe(true);
      expect(parsed.filesAudited).toBe(1);
      expect(parsed.results[0].file.replace(/\\/g, "/")).toContain("lib/features/auth/auth_test.dart");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("rejects non-positive/NaN --max-lines, unknown flags, and missing target paths with exit 1", () => {
    const tmp = makeFixture({ "features/auth/auth.test.ts": DART_SLICE_TEST });
    try {
      for (const args of [
        ["--max-lines", "abc"],
        ["--max-lines", "0"],
        ["--max-lines", "-5"],
        ["--bogus"],
        ["features/does-not-exist"],
      ]) {
        const proc = Bun.spawnSync(["bun", AUDIT_SCRIPT, ...args], {
          cwd: tmp,
          stdout: "pipe",
          stderr: "pipe",
        });
        expect(proc.exitCode).toBe(1);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
