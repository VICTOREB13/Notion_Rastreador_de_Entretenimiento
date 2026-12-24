import { resolve } from "node:path";
import { type DimensionScore, type Deduction, scoreSDD, scoreStructural, scoreTDD, scoreODD } from "./score_rubric";

export * from "./score_rubric";

export interface Diagnosis {
  type: "N/A - Everything in Order" | "Code Defect" | "Infra/Config Defect" | "Hybrid Defect";
  summary: string;
  correctiveAction?: string;
}

export interface SkillScorerResult {
  score: number;
  maxScore: number;
  passed: boolean;
  status: "STATUS: CERTIFIED / MERGE READY" | "STATUS: REVISION REQUIRED";
  dimensions: {
    sdd: DimensionScore;
    structural: DimensionScore;
    tdd: DimensionScore;
    odd: DimensionScore;
  };
  deductions: Deduction[];
  diagnosis: Diagnosis;
  summary: string;
}

export interface ScoreSkillsOptions {
  slice?: string;
  json?: boolean;
  cwd?: string;
}

export function scoreSkills(options: ScoreSkillsOptions = {}): SkillScorerResult {
  const cwd = options.cwd ? resolve(options.cwd) : process.cwd();
  const sdd = scoreSDD(cwd, options.slice);
  const structural = scoreStructural(cwd, options.slice);
  const tdd = scoreTDD(cwd, options.slice);
  const odd = scoreODD(cwd);

  const deductions: Deduction[] = [...sdd.deductions, ...structural.deductions, ...tdd.deductions, ...odd.deductions];

  const totalScore = sdd.score.score + structural.score.score + tdd.score.score + odd.score.score;
  const fatalDom = deductions.some((d) => d.rule === "dom/fatal-limit");
  const passed = totalScore >= 90 && !fatalDom;
  const status: "STATUS: CERTIFIED / MERGE READY" | "STATUS: REVISION REQUIRED" = passed
    ? "STATUS: CERTIFIED / MERGE READY"
    : "STATUS: REVISION REQUIRED";

  let diagnosis: Diagnosis;
  if (passed) {
    if (deductions.length === 0) {
      diagnosis = {
        type: "N/A - Everything in Order",
        summary: "All dimensions meet the canonical quality threshold (100/100 pts).",
      };
    } else {
      diagnosis = {
        type: "N/A - Everything in Order",
        summary: `Certified with observations: ${totalScore}/100 pts with ${deductions.length} non-blocking warning(s).`,
        correctiveAction: "Review warnings and suggestions to reach technical excellence (100 pts).",
      };
    }
  } else if (fatalDom) {
    diagnosis = {
      type: "Code Defect",
      summary: "Fatal DOM budget violation (>=1400 nodes) blocks certification.",
      correctiveAction: "Split views or paginate until every HTML document is <800 nodes.",
    };
  } else {
    const codeDefects = deductions.filter((d) => d.causeType === "Code Defect");
    const infraDefects = deductions.filter((d) => d.causeType === "Infra/Config Defect");
    if (codeDefects.length > 0 && infraDefects.length === 0) {
      diagnosis = {
        type: "Code Defect",
        summary: "Defects found in code, LoC budgets, or test coverage.",
        correctiveAction: "Fix the flagged slice deficiencies without changing contracts.",
      };
    } else if (infraDefects.length > 0 && codeDefects.length === 0) {
      diagnosis = {
        type: "Infra/Config Defect",
        summary: "Friction in Living Docs, SDD contracts, or project config.",
        correctiveAction: "Align organic Living Docs with standard Markdown or fix contracts.",
      };
    } else {
      diagnosis = {
        type: "Hybrid Defect",
        summary: "Simultaneous discrepancies in code and Living Docs/contracts.",
        correctiveAction: "Align contracts/Living Docs first, then fix the code.",
      };
    }
  }

  const summary = `SkillScorer VE-CORE Score: ${totalScore}/100 pts (${status})`;

  return {
    score: totalScore,
    maxScore: 100,
    passed,
    status,
    dimensions: {
      sdd: sdd.score,
      structural: structural.score,
      tdd: tdd.score,
      odd: odd.score,
    },
    deductions,
    diagnosis,
    summary,
  };
}

export function formatCompactReport(result: SkillScorerResult): string {
  const marker = result.passed ? "[OK]" : "[FAIL]";
  const statusLine = `${marker} SkillScorer VE-CORE | Global Score: ${result.score} / ${result.maxScore} pts | ${result.status}`;

  if (result.passed) {
    if (result.deductions.length === 0) return statusLine;
    return `${statusLine} | ${result.deductions.length} non-blocking warning(s) (use --verbose)`;
  }

  const lines: string[] = [statusLine];
  lines.push(
    `Dimensions: SDD ${result.dimensions.sdd.score}/${result.dimensions.sdd.maxScore} | Structure ${result.dimensions.structural.score}/${result.dimensions.structural.maxScore} | TDD ${result.dimensions.tdd.score}/${result.dimensions.tdd.maxScore} | ODD ${result.dimensions.odd.score}/${result.dimensions.odd.maxScore} (use --verbose for full breakdown)`,
  );
  if (result.deductions.length > 0) {
    lines.push("[FAIL] Deductions:");
    for (const ded of result.deductions) {
      lines.push(`- [-${ded.points} pts] [${ded.causeType}] [${ded.rule}]${ded.file ? ` ${ded.file}` : ""}`);
      lines.push(`  ${ded.message}`);
      lines.push(`  -> Suggestion: ${ded.suggestion}`);
    }
  }
  const action = result.diagnosis.correctiveAction ? ` | Action: ${result.diagnosis.correctiveAction}` : "";
  lines.push(`[FAIL] Diagnosis: ${result.diagnosis.type} | ${result.diagnosis.summary}${action}`);
  return lines.join("\n");
}

export function formatTerminalReport(result: SkillScorerResult): string {
  const lines: string[] = [];
  const headerMarker = result.passed ? "[OK]" : "[FAIL]";
  lines.push("================================================================================");
  lines.push(`${headerMarker} SKILLSCORER VE-CORE: QUANTITATIVE TECHNICAL QUALITY ASSESSMENT (0-100 PTS)`);
  lines.push("================================================================================");
  lines.push(`Global Score : ${result.score} / ${result.maxScore} pts`);
  lines.push(`Final Status : ${result.status}`);
  lines.push("--------------------------------------------------------------------------------");
  lines.push("DIMENSION BREAKDOWN:");
  lines.push("--------------------------------------------------------------------------------");

  const dims = [result.dimensions.sdd, result.dimensions.structural, result.dimensions.tdd, result.dimensions.odd];

  for (let i = 0; i < dims.length; i++) {
    const d = dims[i];
    lines.push(`${i + 1}. ${d.name.padEnd(46)}: ${String(d.score).padStart(2)} / ${d.maxScore} pts`);
    for (const c of d.checks) {
      lines.push(`   - ${c.name.padEnd(48)}: ${String(c.score).padStart(2)} / ${String(c.maxScore).padStart(2)} pts`);
      if (c.details) lines.push(`     (${c.details})`);
    }
    lines.push("");
  }

  if (result.deductions.length > 0) {
    lines.push("--------------------------------------------------------------------------------");
    lines.push("[WARN] DEDUCTIONS AND FRICTION DETECTED:");
    lines.push("--------------------------------------------------------------------------------");
    for (const ded of result.deductions) {
      lines.push(`- [-${ded.points} pts] [${ded.causeType}] [${ded.rule}]${ded.file ? ` ${ded.file}` : ""}`);
      lines.push(`  ${ded.message}`);
      lines.push(`  -> Suggestion: ${ded.suggestion}`);
    }
    lines.push("");
  }

  lines.push("================================================================================");
  lines.push(`${headerMarker} ROOT CAUSE DIAGNOSIS:`);
  lines.push(`Type    : ${result.diagnosis.type}`);
  lines.push(`Summary : ${result.diagnosis.summary}`);
  if (result.diagnosis.correctiveAction) {
    lines.push(`Action  : ${result.diagnosis.correctiveAction}`);
  }
  lines.push("================================================================================");

  return lines.join("\n");
}

const USAGE = `Usage: bun .agents/scripts/score_skills.ts [--slice <name>] [--verbose] [--json] [--allow-warning]

Options:
  --slice <name>     Evaluate a single specific Vertical Slice
  --verbose          Emit full detailed report (breakdown by dimension and checks)
  --json             Emit full report as compact JSON (1 line)
  --allow-warning    Return exit code 0 even if score is < 90
  --help, -h         Show this help message
`;

if (import.meta.main) {
  const args = process.argv.slice(2);
  let slice: string | undefined;
  let json = false;
  let verbose = false;
  let allowWarning = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--slice") {
      const value = args[++i];
      if (!value || value.startsWith("--")) {
        console.error("Missing value for --slice.");
        process.exit(1);
      }
      slice = value;
    } else if (a === "--json") json = true;
    else if (a === "--verbose") verbose = true;
    else if (a === "--allow-warning") allowWarning = true;
    else if (a === "--help" || a === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else {
      console.error(`Unknown option '${a}'.`);
      process.exit(1);
    }
  }

  const result = scoreSkills({ slice, json });

  if (json) {
    console.log(JSON.stringify(result));
  } else if (verbose) {
    console.log(formatTerminalReport(result));
  } else {
    console.log(formatCompactReport(result));
  }

  const exitCode = result.passed || allowWarning ? 0 : 1;
  process.exit(exitCode);
}
