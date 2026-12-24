import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { maskStringsAndComments } from "./test_mask";
import { checkCanonicalTriad, extractTestBlocks, findTestFiles, isSliceTest, type TestViolation } from "./test_scan";

export { checkCanonicalTriad, findTestFiles, isSliceTest, maskStringsAndComments };
export type { TestViolation };

export interface FileAuditResult {
  file: string;
  lineCount: number;
  valid: boolean;
  violations: TestViolation[];
}

export interface TestSuiteAuditReport {
  valid: boolean;
  filesAudited: number;
  totalViolations: number;
  errorsCount: number;
  warningsCount: number;
  results: FileAuditResult[];
}

export interface AuditOptions {
  strict?: boolean;
  maxLines?: number;
  checkTriad?: boolean;
}

const FLAKINESS_PATTERNS = [
  {
    pattern: /\b(?:sleep|setTimeout|setInterval)\s*\(/,
    rule: "anti-flakiness/timer",
    message: "Arbitrary timer use prohibited (sleep, setTimeout, setInterval).",
  },
  {
    pattern: /\bFuture\.delayed\s*\(/,
    rule: "anti-flakiness/dart-timer",
    message: "Future.delayed() use prohibited in unit suites.",
  },
];

const TAUTOLOGY_PATTERNS = [
  {
    pattern: /\bexpect\s*\(\s*([a-zA-Z0-9_$]+)\s*\)\s*\.\s*(?:toBe|toEqual|toStrictEqual)\s*\(\s*\1\s*\)/,
    rule: "anti-pattern/tautology",
    message: "Trivial tautological assertion (expect(x).toBe(x)).",
  },
  {
    pattern: /\bexpect\s*\(\s*([a-zA-Z0-9_$]+)\s*,\s*equals\s*\(\s*\1\s*\)\s*\)/,
    rule: "anti-pattern/dart-tautology",
    message: "Dart tautological assertion (expect(x, equals(x))).",
  },
];

const SUPERFICIAL_PATTERNS = [
  {
    pattern: /\.\s*toBeDefined\s*\(\s*\)/,
    rule: "deep-assertions/superficial-defined",
    message: "Superficial assertion 'toBeDefined()'. Validate with toEqual or toMatchObject.",
  },
  {
    pattern: /\.\s*toBeTruthy\s*\(\s*\)/,
    rule: "deep-assertions/superficial-truthy",
    message: "Superficial assertion 'toBeTruthy()'. Validate explicit value.",
  },
  {
    pattern: /\.\s*not\s*\.\s*toBeNull\s*\(\s*\)/,
    rule: "deep-assertions/superficial-not-null",
    message: "Superficial assertion 'not.toBeNull()'. Validate concrete structure.",
  },
  {
    pattern: /\.\s*not\s*\.\s*toBeUndefined\s*\(\s*\)/,
    rule: "deep-assertions/superficial-not-undefined",
    message: "Superficial assertion 'not.toBeUndefined()'. Validate concrete structure.",
  },
];

const ASSERTION_PATTERN =
  /\b(?:expect|expectLater|assert|verify|throwsA)\b|\bassert[A-Z0-9_]|\bverify[A-Z0-9_]|\bassert\./;

export function auditTestContent(filePath: string, content: string, options: AuditOptions = {}): FileAuditResult {
  const strict = options.strict ?? false;
  const isSlice = isSliceTest(filePath);
  const maxLines = options.maxLines ?? (isSlice ? 300 : 500);
  const normalized = content.endsWith("\n") ? content.slice(0, -1) : content;
  const lines = normalized === "" ? [] : normalized.split(/\r?\n/);
  const violations: TestViolation[] = [];

  if (lines.length > maxLines) {
    violations.push({
      file: filePath,
      line: lines.length,
      rule: "structure/loc-budget",
      message: `File has ${lines.length} lines, exceeding the canonical limit of ${maxLines} LoC.`,
      severity: "error",
      snippet: `Total lines: ${lines.length}`,
    });
  }

  const maskedContent = maskStringsAndComments(normalized);
  const maskedLines = maskedContent.split(/\r?\n/);

  for (let i = 0; i < maskedLines.length; i++) {
    const codeLine = maskedLines[i];
    const trimmed = (lines[i] ?? "").trim();
    const lineNum = i + 1;
    for (const item of FLAKINESS_PATTERNS) {
      if (item.pattern.test(codeLine)) {
        violations.push({
          file: filePath,
          line: lineNum,
          rule: item.rule,
          message: item.message,
          severity: "error",
          snippet: trimmed,
        });
      }
    }
    for (const item of TAUTOLOGY_PATTERNS) {
      if (item.pattern.test(codeLine)) {
        violations.push({
          file: filePath,
          line: lineNum,
          rule: item.rule,
          message: item.message,
          severity: "error",
          snippet: trimmed,
        });
      }
    }
    for (const item of SUPERFICIAL_PATTERNS) {
      if (item.pattern.test(codeLine)) {
        violations.push({
          file: filePath,
          line: lineNum,
          rule: item.rule,
          message: item.message,
          severity: strict ? "error" : "warning",
          snippet: trimmed,
        });
      }
    }
  }

  for (const block of extractTestBlocks(normalized, maskedContent)) {
    if (block.body.trim().length === 0) {
      violations.push({
        file: filePath,
        line: block.line,
        rule: "structure/empty-test",
        message: `Test body '${block.name}' is empty with no execution or assertions.`,
        severity: "error",
        snippet: `test("${block.name}", () => {})`,
      });
    } else if (!ASSERTION_PATTERN.test(block.maskedBody)) {
      violations.push({
        file: filePath,
        line: block.line,
        rule: "structure/missing-assertion",
        message: `Test block '${block.name}' has no assertion (missing 'expect()', 'assert', or helper).`,
        severity: "error",
        snippet: `test("${block.name}", ...)`,
      });
    }
  }

  if (options.checkTriad ?? isSlice) {
    for (const tv of checkCanonicalTriad(filePath, normalized, options.checkTriad === true)) {
      violations.push({ ...tv, severity: strict ? "error" : tv.severity });
    }
  }

  const errors = violations.filter((v) => v.severity === "error");
  return { file: filePath, lineCount: lines.length, valid: errors.length === 0, violations };
}

export function auditTestFile(filePath: string, options: AuditOptions = {}): FileAuditResult {
  const fullPath = isAbsolute(filePath) ? filePath : resolve(process.cwd(), filePath);
  if (!existsSync(fullPath)) {
    return {
      file: filePath,
      lineCount: 0,
      valid: false,
      violations: [
        {
          file: filePath,
          line: 0,
          rule: "io/file-not-found",
          message: `Test file does not exist: ${filePath}`,
          severity: "error",
        },
      ],
    };
  }
  return auditTestContent(filePath, readFileSync(fullPath, "utf-8"), options);
}

export function auditTestSuite(paths: string[], options: AuditOptions = {}): TestSuiteAuditReport {
  const allFiles = new Set<string>();
  for (const p of paths) {
    for (const f of findTestFiles(p)) allFiles.add(f);
  }

  const results: FileAuditResult[] = [];
  let errorsCount = 0;
  let warningsCount = 0;
  for (const f of allFiles) {
    const res = auditTestFile(f, options);
    results.push(res);
    for (const v of res.violations) {
      if (v.severity === "error") errorsCount++;
      else warningsCount++;
    }
  }
  return {
    valid: errorsCount === 0,
    filesAudited: results.length,
    totalViolations: errorsCount + warningsCount,
    errorsCount,
    warningsCount,
    results,
  };
}

export function formatAuditReport(report: TestSuiteAuditReport, verbose = false): string {
  const verdict = report.valid ? "PASS" : "FAIL";
  const marker = report.valid ? "[OK]" : "[FAIL]";

  if (verbose) {
    const lines: string[] = [
      "=== TEST SUITE AUDIT (TEST CRAFT) ===",
      `Files audited: ${report.filesAudited}`,
      `Errors: ${report.errorsCount} | Warnings: ${report.warningsCount}`,
      `Verdict: ${verdict}`,
      "",
    ];
    for (const res of report.results) {
      if (res.violations.length === 0) continue;
      lines.push(`${res.file} (${res.lineCount} LoC):`);
      for (const v of res.violations) {
        const tag = v.severity === "error" ? "[FAIL]" : "[WARN]";
        lines.push(`   ${tag} L${v.line} [${v.rule}]: ${v.message}`);
        if (v.snippet) lines.push(`      Snippet: ${v.snippet}`);
      }
    }
    return lines.join("\n");
  }

  const summary = `${marker} Test Craft: ${verdict} (${report.filesAudited} files, ${report.errorsCount} errors, ${report.warningsCount} warnings)`;
  if (report.valid && report.warningsCount === 0) return summary;

  const lines: string[] = [summary];
  for (const res of report.results) {
    for (const v of res.violations) {
      const tag = v.severity === "error" ? "[FAIL]" : "[WARN]";
      lines.push(`${tag} ${res.file}:L${v.line} [${v.rule}] ${v.message}`);
      if (v.snippet) lines.push(`  Snippet: ${v.snippet}`);
    }
  }
  return lines.join("\n");
}

const USAGE =
  "Usage: bun .agents/skills/test-craft/scripts/audit_test_suite.ts [targets...] [--json] [--strict] [--triad] [--verbose] [--max-lines <n>] [--help]";
const DEFAULT_TARGETS = ["src/features", "lib/features", "test/features", "features", "src", "test"];

if (import.meta.main) {
  const args = process.argv.slice(2);
  let isJson = false;
  let isStrict = false;
  let isVerbose = false;
  let checkTriad: boolean | undefined;
  let maxLines: number | undefined;
  const targets: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === "--json") isJson = true;
    else if (arg === "--strict") isStrict = true;
    else if (arg === "--verbose") isVerbose = true;
    else if (arg === "--triad") checkTriad = true;
    else if (arg === "--max-lines") {
      const raw = args[++i];
      if (raw === undefined) {
        console.error("Missing value for --max-lines.");
        process.exit(1);
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        console.error(`Invalid --max-lines value '${raw}'. Use a positive integer.`);
        process.exit(1);
      }
      maxLines = parsed;
    } else if (arg.startsWith("-")) {
      console.error(`Unknown option '${arg}'.`);
      process.exit(1);
    } else {
      targets.push(arg);
    }
  }

  for (const target of targets) {
    const resolved = isAbsolute(target) ? target : resolve(process.cwd(), target);
    if (!existsSync(resolved)) {
      console.error(`Target path does not exist: ${target}`);
      process.exit(1);
    }
  }

  const defaults = DEFAULT_TARGETS.filter((p) => existsSync(join(process.cwd(), p)));
  const effectiveTargets = targets.length > 0 ? targets : defaults.length > 0 ? defaults : ["src"];
  const report = auditTestSuite(effectiveTargets, { strict: isStrict, checkTriad, maxLines });

  if (isJson) console.log(JSON.stringify(report));
  else console.log(formatAuditReport(report, isVerbose));
  process.exit(report.valid ? 0 : 1);
}
