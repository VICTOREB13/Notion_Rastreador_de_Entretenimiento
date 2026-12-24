import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { maskComments } from "./code_scan";
import { collectMarkdownArtifacts } from "./git_paths";
import { countWords, extractElementTexts } from "./jsx_scan";
import { validateLivingDoc } from "./living_doc";
import { addDed, findFiles, isTestFileName, toPosixPath, type Deduction, type DimensionScore } from "./score_shared";

const BANNED_SLOP =
  /\b(hol[ií]stico|sinergia|paradigma|vanguardia|viaje digital|desbloquea el potencial|soluci[oó]n integral|catalizador|experiencia transformadora|empoderamiento|revolucionario)\b/i;

const UI_EXT_RE = /\.(?:ts|tsx|js|jsx|dart|html|vue|svelte)$/i;
const UI_ROOTS = ["src", "app", "lib"];

function maskUiComments(raw: string, file: string): string {
  if (/\.(?:html|vue|svelte)$/i.test(file)) {
    return raw.replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\r\n]/g, " "));
  }
  return maskComments(raw);
}

function isUiTestFile(file: string): boolean {
  const posix = toPosixPath(file);
  return isTestFileName(basename(file)) || /(?:^|\/)(?:__tests__|__mocks__)\//.test(posix);
}

export function scoreODD(cwd: string): { score: DimensionScore; deductions: Deduction[] } {
  const d: Deduction[] = [];
  const livingDocs = collectMarkdownArtifacts(cwd);

  let c1Loss = 0;
  for (const relPath of livingDocs) {
    const full = join(cwd, relPath);
    if (!existsSync(full)) {
      c1Loss += 5;
      addDed(
        d,
        "ODD",
        "odd/living-doc-missing",
        5,
        `Required Living Doc '${relPath}' does not exist.`,
        `Create '${relPath}' in standard Markdown with flat frontmatter.`,
        "Infra/Config Defect",
        relPath,
      );
      continue;
    }
    const res = validateLivingDoc(readFileSync(full, "utf-8"), full);
    if (!res.valid) {
      c1Loss += 5;
      addDed(
        d,
        "ODD",
        "odd/living-doc-invalid",
        5,
        `Living Doc '${relPath}' is invalid: ${res.errors.join("; ")}`,
        "Align frontmatter and standard relative links.",
        "Infra/Config Defect",
        relPath,
      );
    }
  }
  const c1Score = Math.max(0, 15 - c1Loss);

  const cf = UI_ROOTS.flatMap((root) => findFiles(join(cwd, root), UI_EXT_RE)).filter((f) => !isUiTestFile(f));
  let c2Loss = 0;
  for (const f of cf) {
    const masked = maskUiComments(readFileSync(f, "utf-8"), f);
    const slop = masked.match(BANNED_SLOP);
    if (slop) {
      c2Loss += 2;
      addDed(
        d,
        "ODD",
        "odd/anti-slop-buzzword",
        2,
        `Banned marketing slop: '${slop[0]}'.`,
        "Use clear plain language.",
        "Code Defect",
        f,
      );
    }
    for (const heading of extractElementTexts(masked, "heading")) {
      const words = countWords(heading);
      if (words > 5) {
        c2Loss += 2;
        addDed(
          d,
          "ODD",
          "odd/anti-slop-heading",
          2,
          `Heading has ${words} words (max 5): '${heading}'.`,
          "Limit headings to <= 5 words.",
          "Code Defect",
          f,
        );
      }
    }
    for (const button of extractElementTexts(masked, "button")) {
      const words = countWords(button);
      if (words > 2) {
        c2Loss += 2;
        addDed(
          d,
          "ODD",
          "odd/anti-slop-button",
          2,
          `Button has ${words} words (max 2): '${button}'.`,
          "Limit buttons to 1-2 action words.",
          "Code Defect",
          f,
        );
      }
    }
  }
  const c2Score = Math.max(0, 10 - c2Loss);

  return {
    score: {
      name: "Organic Governance & Anti-Slop (ODD)",
      maxScore: 25,
      score: c1Score + c2Score,
      checks: [
        {
          name: "Compliant organic Living Docs (standard Markdown + frontmatter)",
          maxScore: 15,
          score: c1Score,
          details: `${livingDocs.length} Living Docs audited`,
        },
        {
          name: "Anti-Slop Directive in UI and copy (Plain Language)",
          maxScore: 10,
          score: c2Score,
          details: `${cf.length} files scanned`,
        },
      ],
    },
    deductions: d,
  };
}
