import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  collectMarkdownArtifacts,
  defaultGit,
  normalizeDiffPaths,
  normalizeStatusPaths,
  parseArgs,
  REQUIRED_LIVING_DOCS,
  resolveBaseRef,
  selectChangedArtifacts,
  type CliDeps,
  type CliOptions,
} from "./git_paths";
import { validateArtifacts } from "./living_doc";

export * from "./artifact_text";
export * from "./git_paths";
export * from "./living_doc";

const GIT_QUOTEPATH = ["-c", "core.quotepath=false"];

export function printUsage(log: (line: string) => void): void {
  log("Usage: bun .agents/scripts/validate_existing_artifacts.ts [--changed] [--base <ref>] [--verbose]");
  log("");
  log("Options:");
  log("  --changed       Validate only changed Living Docs .md under artifacts/ in the diff.");
  log("  --base <ref>    Base ref for diff (default: origin/main, main, or HEAD~1).");
  log("  --verbose       Restore detailed output (banner, Base ref, and [PASS] per document).");
  log("  --help, -h      Show this help message.");
}

function missingRequiredDocs(cwd: string): string[] {
  return REQUIRED_LIVING_DOCS.filter((doc) => !existsSync(join(cwd, doc)));
}

export function main(argv: string[], deps: CliDeps): number {
  const options: CliOptions = parseArgs(argv);
  if (options.help) {
    printUsage(deps.log);
    return 0;
  }

  const git = deps.git ?? defaultGit(deps.cwd);
  let targetPaths: string[];

  if (options.changed) {
    const base = resolveBaseRef(git, options.base);
    let rawChanged: string[];
    if (base) {
      const diffOutput = git([...GIT_QUOTEPATH, "diff", "--name-only", "-z", `${base}...HEAD`]);
      if (diffOutput === null) {
        deps.log(`[FAIL] Error: cannot run git diff against base ref '${base}'. Verify the ref exists.`);
        return 1;
      }
      const statusOutput = git([...GIT_QUOTEPATH, "status", "--porcelain", "-z", "-uall"]);
      rawChanged = [...normalizeDiffPaths(diffOutput), ...normalizeStatusPaths(statusOutput)];
    } else {
      rawChanged = normalizeStatusPaths(git([...GIT_QUOTEPATH, "status", "--porcelain", "-z", "-uall"]));
    }

    const missingRequired = missingRequiredDocs(deps.cwd);
    if (missingRequired.length > 0) {
      for (const doc of missingRequired) {
        deps.log(`[FAIL] ${doc}`);
        deps.log(`- Required Living Doc not found: '${doc}'.`);
      }
      deps.log("Living Docs Result: FAILURES DETECTED");
      return 1;
    }

    targetPaths = selectChangedArtifacts(rawChanged, deps.cwd);
    if (targetPaths.length === 0) {
      if (options.verbose) {
        deps.log("=== DIFF-SCOPED LIVING DOCS VALIDATION ===");
        deps.log(`Base ref: ${base ?? "(no base ref, local changes only)"}`);
        deps.log("No modified Living Docs .md under artifacts/. Nothing to validate.");
      } else {
        deps.log("No Living Docs changes. Nothing to validate.");
      }
      return 0;
    }
    if (options.verbose) {
      deps.log(`=== VALIDATING ${targetPaths.length} CHANGED LIVING DOC(S) (diff-scoped) ===`);
      deps.log(`Base ref: ${base ?? "(no base ref, local changes only)"}`);
    }
  } else {
    targetPaths = collectMarkdownArtifacts(deps.cwd);
    if (options.verbose) {
      deps.log(`=== VALIDATING ${targetPaths.length} ORGANIC LIVING DOC(S) UNDER artifacts/ ===`);
    }
  }

  const { passed, results } = validateArtifacts(targetPaths, deps.cwd);

  if (options.verbose) {
    for (const result of results) {
      deps.log(`${result.valid ? "[PASS]" : "[FAIL]"} ${result.artifact} (Valid: ${result.valid})`);
      if (!result.valid) {
        for (const error of result.errors) deps.log(`  - ${error}`);
      }
    }
    deps.log(passed ? `Living Docs Result: ALL ${results.length} PASSED` : "Living Docs Result: FAILURES DETECTED");
    return passed ? 0 : 1;
  }

  if (passed) {
    if (options.changed) {
      const passedLines = results.map((r) => `[PASS] ${r.artifact}`).join(", ");
      deps.log(`[OK] Living Docs (changed): ${passedLines} | ALL ${results.length} PASSED`);
    } else {
      deps.log(`[OK] Living Docs: ALL ${results.length} PASSED`);
    }
    return 0;
  }

  for (const result of results) {
    if (result.valid) continue;
    deps.log(`[FAIL] ${result.artifact}`);
    for (const error of result.errors) deps.log(`- ${error}`);
  }
  deps.log("Living Docs Result: FAILURES DETECTED");
  return 1;
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2), { cwd: process.cwd(), log: (line) => console.log(line) }));
}
