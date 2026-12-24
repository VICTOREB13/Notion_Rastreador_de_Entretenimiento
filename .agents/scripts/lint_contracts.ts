import { existsSync, readdirSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { parseSpecContracts } from "./contract_spec";
import { extractCodeEndpoints, STACK_EXTENSIONS, type SupportedStack } from "./contract_extractors";
import { IGNORED_DIRS, hasPathSegment, isTestFileName, relativePosix } from "./score_shared";

export * from "./contract_spec";
export * from "./contract_extractors";

export interface LintContractsOptions {
  specFile?: string;
  srcDirs?: string[];
  stack?: SupportedStack | "auto";
  slice?: string;
  json?: boolean;
  allowMissing?: boolean;
  allowOrphans?: boolean;
  allowEmpty?: boolean;
  cwd?: string;
}

export interface LintContractsResult {
  valid: boolean;
  contracts: string[];
  codeEndpoints: string[];
  missing: string[];
  orphans: string[];
  scannedFilesCount: number;
  stackDetected: string;
  summary: string;
}

export const DEFAULT_SRC_DIRS = ["src", "lib", "routes", "app", "features", "cmd", "internal", "packages", "services"];
const ALL_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".dart", ".php", ".py", ".go", ".rs"];

const TEST_FILE_RE = /^(?:.*\.(?:test|spec)\.[cm]?[jt]sx?|.*_test\.(?:go|dart)|test_.*\.py)$/i;

export function findSourceFiles(dirs: string[], extensions: string[]): string[] {
  const files: string[] = [];
  const exts = new Set(extensions.map((e) => (e.startsWith(".") ? e : `.${e}`)));

  function walk(currentDir: string) {
    if (!existsSync(currentDir)) return;
    try {
      for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
            walk(join(currentDir, entry.name));
          }
        } else if (entry.isFile() && exts.has(extname(entry.name).toLowerCase())) {
          if (isTestFileName(entry.name) || TEST_FILE_RE.test(entry.name)) continue;
          files.push(join(currentDir, entry.name));
        }
      }
    } catch {
      /* ignore unreadable directory */
    }
  }

  for (const d of dirs) walk(resolve(d));
  return files;
}

export function detectStack(files: string[]): SupportedStack {
  const counts: Record<SupportedStack, number> = {
    node: 0,
    flutter: 0,
    laravel: 0,
    python: 0,
    go: 0,
    rust: 0,
  };
  for (const f of files) {
    const ext = extname(f).toLowerCase();
    if (ext === ".ts" || ext === ".tsx" || ext === ".js" || ext === ".jsx") counts.node++;
    else if (ext === ".dart") counts.flutter++;
    else if (ext === ".php") counts.laravel++;
    else if (ext === ".py") counts.python++;
    else if (ext === ".go") counts.go++;
    else if (ext === ".rs") counts.rust++;
  }
  let topStack: SupportedStack = "node";
  let topCount = 0;
  for (const [stack, count] of Object.entries(counts) as [SupportedStack, number][]) {
    if (count > topCount) {
      topStack = stack;
      topCount = count;
    }
  }
  return topStack;
}

function filterBySlice(endpoints: ReturnType<typeof extractCodeEndpoints>, cwd: string, slice: string) {
  return endpoints.filter((endpoint) => {
    const rel = endpoint.source ? relativePosix(cwd, endpoint.source) : "";
    return (
      hasPathSegment(rel, slice) || hasPathSegment(endpoint.canonical, slice) || hasPathSegment(endpoint.path, slice)
    );
  });
}

export function lintContracts(options: LintContractsOptions = {}): LintContractsResult {
  const cwd = options.cwd ? resolve(options.cwd) : process.cwd();
  const specFile = options.specFile
    ? resolve(cwd, options.specFile)
    : join(cwd, "artifacts", "architecture", "api_spec.md");
  const candidateDirs = (options.srcDirs && options.srcDirs.length > 0 ? options.srcDirs : DEFAULT_SRC_DIRS).map((d) =>
    resolve(cwd, d),
  );

  const specContracts = parseSpecContracts(specFile, options.slice);
  const codeFiles = findSourceFiles(candidateDirs, ALL_EXTENSIONS);

  const stack: SupportedStack | "auto" = options.stack ?? "auto";
  const detectedStack = stack === "auto" ? detectStack(codeFiles) : stack;
  const codeEndpoints = extractCodeEndpoints(codeFiles, stack);
  const activeCodeEndpoints = options.slice ? filterBySlice(codeEndpoints, cwd, options.slice) : codeEndpoints;

  const specSet = new Set(specContracts.map((c) => c.canonical));
  const codeSet = new Set(activeCodeEndpoints.map((c) => c.canonical));
  const missing = specContracts.filter((sc) => !codeSet.has(sc.canonical)).map((sc) => sc.canonical);
  const orphans = activeCodeEndpoints.filter((ce) => !specSet.has(ce.canonical)).map((ce) => ce.canonical);

  const emptyAccepted =
    codeFiles.length === 0 &&
    options.allowEmpty === true &&
    (specContracts.length === 0 || options.allowMissing === true);
  const valid =
    emptyAccepted || (!(missing.length > 0 && !options.allowMissing) && !(orphans.length > 0 && !options.allowOrphans));

  const endpointLabel = activeCodeEndpoints.length === 1 ? "endpoint" : "endpoints";
  const orphanLabel = orphans.length === 1 ? "orphan" : "orphans";
  const summary = valid
    ? `[OK] SDD Contract Guard: ${specContracts.length} spec, ${activeCodeEndpoints.length} code ${endpointLabel} (${codeFiles.length} files [${detectedStack}]).`
    : `[FAIL] SDD Contract Drift: ${missing.length} missing in code, ${orphans.length} ${orphanLabel} without spec.`;

  return {
    valid,
    contracts: specContracts.map((c) => c.canonical),
    codeEndpoints: activeCodeEndpoints.map((c) => c.canonical),
    missing,
    orphans,
    scannedFilesCount: codeFiles.length,
    stackDetected: detectedStack,
    summary,
  };
}

function requireValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}.`);
  return value;
}

export function parseCliArgs(args: string[]): LintContractsOptions {
  let specFile: string | undefined, slice: string | undefined;
  const srcDirs: string[] = [];
  let stack: SupportedStack | "auto" = "auto";
  let json = false,
    allowMissing = false,
    allowOrphans = false,
    allowEmpty = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--spec") specFile = requireValue(args, i++, arg);
    else if (arg === "--src" || arg === "-s") srcDirs.push(requireValue(args, i++, arg));
    else if (arg === "--stack") {
      const value = requireValue(args, i++, arg).toLowerCase();
      const known = Object.keys(STACK_EXTENSIONS) as SupportedStack[];
      if (value !== "auto" && !known.includes(value as SupportedStack)) {
        throw new Error(`Unknown --stack '${value}'. Use auto, ${known.join(", ")}.`);
      }
      stack = value as SupportedStack | "auto";
    } else if (arg === "--slice") slice = requireValue(args, i++, arg);
    else if (arg === "--json") json = true;
    else if (arg === "--allow-missing") allowMissing = true;
    else if (arg === "--allow-orphans") allowOrphans = true;
    else if (arg === "--allow-empty") allowEmpty = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(`
Usage: bun .agents/scripts/lint_contracts.ts [--spec <api_spec.md>] [--src <dir>] [--stack <auto|node|flutter|laravel|python|go|rust>] [--json]

Options:
  --spec <path>       Path to api_spec.md or api/ directory (default: artifacts/architecture/api_spec.md + api/*.md)
  --src, -s <dir>     Source dir(s) to scan (default: src, lib, routes, app, features, cmd, internal, packages, services)
  --stack <name>      Tech stack to audit (node, flutter, laravel, python, go, rust, auto)
  --slice <name>      Filter contracts and routes by Vertical Slice
  --json              Emit structured JSON output
  --allow-missing     Do not fail on spec contracts not yet implemented (TDD Red Phase)
  --allow-orphans     Do not fail on undocumented endpoints in code
  --allow-empty       Accept 0 code files if repo is an initial template
  --help, -h          Show this help
`);
      process.exit(0);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option '${arg}'.`);
    }
  }

  return {
    specFile,
    srcDirs: srcDirs.length > 0 ? srcDirs : undefined,
    stack,
    slice,
    json,
    allowMissing,
    allowOrphans,
    allowEmpty,
  };
}

if (import.meta.main) {
  let options: LintContractsOptions;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[FAIL] ${(error as Error).message}`);
    process.exit(1);
  }
  const result = lintContracts(options);

  if (options.json) {
    console.log(JSON.stringify(result));
  } else {
    console.log(result.summary);
    if (result.missing.length > 0) {
      console.log("\n[WARN] Pending contracts to implement in code (Missing):");
      for (const m of result.missing) console.log(`   - ${m}`);
    }
    if (result.orphans.length > 0) {
      console.log("\n[WARN] Orphan endpoints implemented without a contract in api_spec.md (Orphans):");
      for (const o of result.orphans) console.log(`   - ${o}`);
    }
  }

  process.exit(result.valid ? 0 : 1);
}
