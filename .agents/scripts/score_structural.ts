import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  addDed,
  countLines,
  findFiles,
  hasPathSegment,
  relativePosix,
  type Deduction,
  type DimensionScore,
} from "./score_shared";

const SOURCE_RE = /\.(?:ts|tsx|js|jsx|dart|go|rs)$/i;
const SOURCE_ROOTS = ["src", "lib", "app", "cmd", "internal"];

export function scoreStructural(cwd: string, slice?: string): { score: DimensionScore; deductions: Deduction[] } {
  const d: Deduction[] = [];
  const sourceFiles = SOURCE_ROOTS.flatMap((root) => findFiles(join(cwd, root), SOURCE_RE));
  const agentScripts = slice ? [] : findFiles(join(cwd, ".agents", "scripts"), /\.ts$/i);
  const rel = (file: string) => relativePosix(cwd, file);
  const tf = [...(slice ? sourceFiles.filter((f) => hasPathSegment(rel(f), slice)) : sourceFiles), ...agentScripts];
  let c1Loss = 0;
  for (const f of tf) {
    const max = /(?:^|\/)features\//.test(rel(f)) ? 300 : 500;
    const lines = countLines(readFileSync(f, "utf-8"));
    if (lines > max) {
      c1Loss += 5;
      addDed(
        d,
        "Structure",
        "structure/loc-budget",
        5,
        `File '${f}' exceeds limit (${lines} > ${max} LoC).`,
        `Split into submodules <${max} LoC.`,
        "Code Defect",
        f,
      );
    }
  }
  const c1Score = Math.max(0, 15 - c1Loss);

  let c2Loss = 0;
  const htmls = findFiles(cwd, /\.html$/i);
  for (const h of htmls) {
    const tags = (readFileSync(h, "utf-8").match(/<[a-zA-Z0-9-]+(?:\s|>|\/)/g) || []).length;
    if (tags >= 1400) {
      c2Loss = Math.max(c2Loss, 10);
      addDed(
        d,
        "Structure",
        "dom/fatal-limit",
        10,
        `Fatal DOM violation in '${h}': ${tags} nodes (max 1400).`,
        "Paginate or virtualize.",
        "Code Defect",
        h,
      );
    } else if (tags >= 800) {
      c2Loss = Math.max(c2Loss, 5);
      addDed(
        d,
        "Structure",
        "dom/warning-budget",
        5,
        `DOM warning in '${h}': ${tags} nodes (optimal <800).`,
        "Optimize components to <800 nodes.",
        "Code Defect",
        h,
      );
    }
  }
  const c2Score = Math.max(0, 10 - c2Loss);

  return {
    score: {
      name: "Structural Quality & LoC Budgets",
      maxScore: 25,
      score: c1Score + c2Score,
      checks: [
        {
          name: "Files within LoC budgets (<300 slices, <500 general)",
          maxScore: 15,
          score: c1Score,
          details: `${tf.length} files audited`,
        },
        {
          name: "DOM budget < 800 nodes optimal (0 limit violations)",
          maxScore: 10,
          score: c2Score,
          details: `${htmls.length} HTML files scanned`,
        },
      ],
    },
    deductions: d,
  };
}
