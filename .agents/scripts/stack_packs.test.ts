import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SKILLS_DIR = join(ROOT, ".agents", "skills");

const CORE_SKILLS = [
  "verify",
  "quality-gate",
  "test-craft",
  "artifact-standards",
  "vsa-contracts",
  "refactor-untangle",
  "release-pipeline",
  "mdxcn",
];

const STACK_PACKS = ["stack-go", "stack-rust", "stack-enterprise", "stack-mobile"];

const RETIRED_MECHANISMS = [
  "circuit_breaker",
  "antigravity-harness-core",
  "pack_task",
  "worktree.ts",
  "learned_heuristics",
];

const REMOVED_PATHS = [
  ".agents/plugins",
  ".agents/plugins.json",
  ".agents/models.yaml",
  ".agents/scripts/circuit_breaker.ts",
  ".agents/scripts/circuit_breaker_core.ts",
  ".agents/scripts/auto_heal.ts",
  ".agents/scripts/distill_session.ts",
  ".agents/scripts/pack_task.ts",
  ".agents/scripts/worktree.ts",
  ".agents/scripts/harness_io.ts",
  ".agents/scripts/root_cause.ts",
  ".agents/skills/quality-gate/rules",
  ".agents/skills/artifact-standards/references/schemas/learned_heuristics.md",
  ".agents/skills/artifact-standards/references/schemas",
  ".agents/skills/artifact-standards/scripts/validate_artifact.ts",
  ".agents/skills/amicro",
  ".agents/skills/mdxcn/references/artifacts_recipes.md",
  "artifacts/planning",
  "artifacts/audit_reports",
  "artifacts/architecture/abstractions.md",
];

interface SkillDocument {
  name: string;
  path: string;
  content: string;
  lines: string[];
}

function loadSkill(name: string): SkillDocument {
  const path = join(SKILLS_DIR, name, "SKILL.md");
  const content = existsSync(path) ? readFileSync(path, "utf-8") : "";
  return { name, path, content, lines: content.split(/\r?\n/) };
}

function frontmatterBounds(lines: string[]): { start: number; end: number } | null {
  if (lines.length === 0 || lines[0].trim() !== "---") return null;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") return { start: 0, end: i };
  }
  return null;
}

function frontmatterValue(lines: string[], key: string): string {
  const bounds = frontmatterBounds(lines);
  if (!bounds) return "";
  const prefix = `${key}:`;
  for (let i = bounds.start + 1; i < bounds.end; i++) {
    const line = lines[i];
    if (!line.startsWith(prefix)) continue;
    const inline = line.slice(prefix.length).trim();
    if (inline && inline !== ">-" && inline !== ">" && inline !== "|") return inline;
    for (let j = i + 1; j < bounds.end; j++) {
      const next = lines[j].trim();
      if (next.length > 0) return next;
    }
    return "";
  }
  return "";
}

function findRetiredReferences(content: string): string[] {
  const lower = content.toLowerCase();
  return RETIRED_MECHANISMS.filter((token) => lower.includes(token.toLowerCase()));
}

const allSkills = [...CORE_SKILLS, ...STACK_PACKS].map(loadSkill);

describe("Stack Packs & Skills Contract (stack_packs.test.ts)", () => {
  describe("1. Boundary & Schema Contract (SKILL.md válido)", () => {
    it("las 8 skills core y los 4 Stack Packs declaran su SKILL.md", () => {
      expect(CORE_SKILLS).toHaveLength(8);
      expect(STACK_PACKS).toHaveLength(4);
      for (const skill of allSkills) {
        expect({ skill: skill.name, exists: existsSync(skill.path) }).toEqual({ skill: skill.name, exists: true });
      }
    });

    it("cada SKILL.md abre y cierra el frontmatter YAML con '---'", () => {
      for (const skill of allSkills) {
        const bounds = frontmatterBounds(skill.lines);
        expect({ skill: skill.name, hasFrontmatter: bounds !== null }).toEqual({
          skill: skill.name,
          hasFrontmatter: true,
        });
        expect(skill.lines[0].trim()).toBe("---");
      }
    });

    it("el campo 'name' coincide con el directorio de la skill", () => {
      for (const skill of allSkills) {
        expect({ skill: skill.name, name: frontmatterValue(skill.lines, "name") }).toEqual({
          skill: skill.name,
          name: skill.name,
        });
      }
    });

    it("cada SKILL.md declara description no vacía y bloque permissions", () => {
      for (const skill of allSkills) {
        expect({ skill: skill.name, description: frontmatterValue(skill.lines, "description") }).not.toEqual({
          skill: skill.name,
          description: "",
        });
        expect({ skill: skill.name, permissions: frontmatterValue(skill.lines, "permissions") }).not.toEqual({
          skill: skill.name,
          permissions: "",
        });
      }
    });

    it("la skill verify respeta el límite de 150 líneas", () => {
      const verify = allSkills.find((skill) => skill.name === "verify")!;
      expect(verify.content.length).toBeGreaterThan(0);
      expect(verify.lines.length).toBeLessThanOrEqual(150);
    });
  });

  describe("2. Business Happy Path (mecanismos retirados ausentes)", () => {
    it("ningún SKILL.md referencia circuit_breaker, antigravity-harness-core, pack_task, worktree.ts ni learned_heuristics", () => {
      for (const skill of allSkills) {
        expect({ skill: skill.name, retired: findRetiredReferences(skill.content) }).toEqual({
          skill: skill.name,
          retired: [],
        });
      }
    });

    it("AGENTS.md no referencia los mecanismos retirados", () => {
      const agentsPath = join(ROOT, "AGENTS.md");
      const content = readFileSync(agentsPath, "utf-8");
      expect(findRetiredReferences(content)).toEqual([]);
      expect(content).toContain("VE-CORE v2");
    });

    it("ninguno de los archivos y directorios podados existe en disco (ni siquiera untracked)", () => {
      for (const relativePath of REMOVED_PATHS) {
        expect({ path: relativePath, exists: existsSync(join(ROOT, relativePath)) }).toEqual({
          path: relativePath,
          exists: false,
        });
      }
    });
  });

  describe("3. Domain Invariants & Edge Cases", () => {
    it("las skills de ejecución declaran permisos de terminal coherentes con su rol", () => {
      const expected: Record<string, boolean> = {
        "vsa-contracts": true,
        "test-craft": true,
        "quality-gate": true,
        verify: true,
        "release-pipeline": true,
        "refactor-untangle": true,
        "artifact-standards": false,
      };
      for (const [skillName, terminal] of Object.entries(expected)) {
        const skill = allSkills.find((candidate) => candidate.name === skillName)!;
        expect({ skill: skillName, terminal: /terminal:\s*true/.test(skill.content) }).toEqual({
          skill: skillName,
          terminal,
        });
      }
    });

    it("la skill verify define la taxonomía completa del Walk en vivo", () => {
      const verify = allSkills.find((skill) => skill.name === "verify")!;
      for (const verdict of ["PASS", "FAIL", "NOT WALKABLE", "needs-human"]) {
        expect({ verdict, present: verify.content.includes(verdict) }).toEqual({ verdict, present: true });
      }
      expect(verify.content).toContain("Construir");
      expect(verify.content).toContain("orca orchestration worker-start");
    });

    it("detecta referencias retiradas con el mismo patrón usado por la auditoría", () => {
      expect(findRetiredReferences("bun .agents/scripts/worktree.ts add")).toEqual(["worktree.ts"]);
      expect(findRetiredReferences("bun .agents/scripts/pack_task.ts --capability test-craft")).toEqual(["pack_task"]);
      expect(findRetiredReferences("regla FIFO en learned_heuristics.md")).toEqual(["learned_heuristics"]);
      expect(findRetiredReferences("orca worktree create --name backend")).toEqual([]);
    });
  });
});
