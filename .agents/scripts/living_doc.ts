import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  extractH2Headings,
  isValidIsoCalendarDate,
  normalizeHeading,
  parseInlineList,
  stripCodeRegions,
  stripInlineComment,
  stripQuotes,
} from "./artifact_text";

export interface LivingDocValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ArtifactResult {
  artifact: string;
  valid: boolean;
  errors: string[];
}

function validateSkeletonSections(tipoRaw: string, fm: Record<string, string>, body: string): string[] {
  const tipo = normalizeHeading(stripQuotes(tipoRaw));
  if (!tipo) return [];
  const h2Raw = extractH2Headings(body);
  const h2 = h2Raw.map(normalizeHeading);
  const errors: string[] = [];
  const visible = stripCodeRegions(body);

  if (tipo === "overview") {
    if (!h2.some((h) => h.includes("alcance"))) errors.push("Overview skeleton requires section '## Alcance'.");
    if (!h2.some((h) => h.includes("indice"))) errors.push("Overview skeleton requires section '## Índice'.");
  } else if (tipo === "arquitectura" || tipo === "architecture") {
    if (!stripQuotes(fm["stack_pack"] ?? "")) {
      errors.push("Architecture skeleton requires non-empty 'stack_pack' in frontmatter.");
    }
    if (!h2.some((h) => h.includes("topolog"))) {
      errors.push("Architecture skeleton requires section '## Topología'.");
    }
    if (!h2.some((h) => h.includes("fronteras") || h.includes("adr") || h.includes("boundar"))) {
      errors.push("Architecture skeleton requires section '## Fronteras' or '## ADRs'.");
    }
  } else if (tipo === "changelog") {
    if (!h2Raw.some((h) => /^\[(?:unreleased|\d+\.\d+\.\d+[^\]]*)\]/i.test(h))) {
      errors.push("Changelog skeleton requires at least one '## [Unreleased]' or '## [X.Y.Z]' section.");
    }
  } else if (tipo === "api_spec") {
    const isPartitionedIndex = /\]\(\s*(?:\.\/)?api\/[^)#\s]+\.md(?:#[^)]+)?\s*\)/i.test(visible);
    if (isPartitionedIndex) {
      if (!h2.some((h) => h.includes("indice") || h.includes("dominios"))) {
        errors.push("Partitioned 'api_spec' index requires section '## Índice' or '## Dominios'.");
      }
    } else {
      if (!h2.some((h) => h.includes("modelos"))) errors.push("API spec skeleton requires section '## Modelos'.");
      if (!h2.some((h) => h.includes("endpoints"))) errors.push("API spec skeleton requires section '## Endpoints'.");
    }
  } else if (tipo === "design_system") {
    if (!h2.some((h) => h.includes("tokens"))) errors.push("Design system skeleton requires section '## Tokens'.");
    if (!h2.some((h) => h.includes("componentes"))) {
      errors.push("Design system skeleton requires section '## Componentes'.");
    }
  }

  return errors;
}

function linkBases(filePath?: string): string[] {
  if (filePath) return [dirname(resolve(filePath))];
  const cwd = process.cwd();
  return [cwd, join(cwd, "artifacts")];
}

function validateRelativeLinks(body: string, filePath?: string): string[] {
  const visible = stripCodeRegions(body);
  const bases = linkBases(filePath);
  const errors: string[] = [];
  const seen = new Set<string>();
  const linkRegex = /(!?)\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+["'][^)]*["'])?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(visible)) !== null) {
    if (match[1] === "!") continue;
    let target = match[2].trim();
    if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1).trim();
    if (!target || target.startsWith("#")) continue;
    const clean = target.split("#")[0].split("?")[0].trim();
    if (!clean || !/\.md$/i.test(clean)) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith("//") || clean.startsWith("/")) continue;
    if (/^[A-Za-z]:[\\/]/.test(clean)) continue;
    let decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {
      /* keep raw target */
    }
    const normalized = decoded.replace(/\\/g, "/");
    const exists = bases.some((base) => existsSync(resolve(base, normalized)));
    if (!exists && !seen.has(target)) {
      seen.add(target);
      errors.push(`Broken relative Markdown link '${target}': target file does not exist.`);
    }
  }
  return errors;
}

export function validateLivingDoc(content: string, filePath?: string): LivingDocValidationResult {
  const errors: string[] = [];
  const lines = content.split(/\r?\n/);

  if (lines.length === 0 || lines[0].trim() !== "---") {
    errors.push("Document must start on line 1 with YAML frontmatter ('---').");
    return { valid: false, errors };
  }

  let closingIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      closingIndex = i;
      break;
    }
  }
  if (closingIndex === -1) {
    errors.push("YAML frontmatter is missing closing '---'.");
    return { valid: false, errors };
  }

  const fm: Record<string, string> = {};
  const listValues: Record<string, string[]> = {};
  let currentKey: string | null = null;

  for (let i = 1; i < closingIndex; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (/^\s*-\s+/.test(rawLine)) {
      if (!currentKey) {
        errors.push(`Orphan list item in frontmatter (line ${i + 1}).`);
        continue;
      }
      const rawItem = rawLine.replace(/^\s*-\s+/, "");
      const val = stripQuotes(stripInlineComment(rawItem.trim()));
      listValues[currentKey] = listValues[currentKey] ?? [];
      if (val) listValues[currentKey].push(val);
      continue;
    }

    if (/^\s+/.test(rawLine)) {
      errors.push(`Nested YAML property not allowed (line ${i + 1}): '${trimmed}'. Use flat properties.`);
      continue;
    }

    const colonIdx = rawLine.indexOf(":");
    if (colonIdx === -1) {
      errors.push(`Invalid YAML syntax in frontmatter (line ${i + 1}): '${trimmed}'.`);
      continue;
    }

    const key = rawLine.slice(0, colonIdx).trim();
    const val = stripInlineComment(rawLine.slice(colonIdx + 1).trim());
    currentKey = key;
    fm[key] = val;
  }

  const hasTitle = Boolean(stripQuotes(fm["title"] ?? ""));
  const hasTipo = Boolean(stripQuotes(fm["tipo"] ?? ""));
  if (!hasTitle && !hasTipo) {
    errors.push("Frontmatter must declare at least 'title' or 'tipo' (Obsidian/Quartz compatible).");
  }

  if ("fecha" in fm && fm["fecha"]) {
    const fecha = stripQuotes(fm["fecha"]);
    if (!isValidIsoCalendarDate(fecha)) {
      errors.push(`Invalid 'fecha' field ('${fecha}'). Use a real ISO YYYY-MM-DD date.`);
    }
  }

  if ("tags" in fm) {
    const rawTags = fm["tags"].trim();
    const tags =
      rawTags.startsWith("[") && rawTags.endsWith("]") ? parseInlineList(rawTags) : (listValues["tags"] ?? []);
    if (tags.length > 10) {
      errors.push(`Tags budget exceeded: ${tags.length} tags (max allowed: 10).`);
    }
  }

  const body = lines.slice(closingIndex + 1).join("\n");
  const visible = stripCodeRegions(body);
  if (/\[.*?\]\(\s*file:\/\/\/[^)]+\)/i.test(visible)) {
    errors.push("Local link 'file:///' detected. Use standard relative Markdown links.");
  }
  if (/\[\[PLANTILLA_[A-Za-z0-9_]+(?:\|[^\]]+)?\]\]/.test(visible)) {
    errors.push("Uninstantiated placeholder '[[PLANTILLA_*]]' detected. Use standard relative Markdown links.");
  }

  if (hasTipo) {
    errors.push(...validateSkeletonSections(fm["tipo"], fm, body));
  }
  errors.push(...validateRelativeLinks(body, filePath));

  return { valid: errors.length === 0, errors };
}

export function validateArtifacts(paths: string[], cwd: string): { passed: boolean; results: ArtifactResult[] } {
  const results: ArtifactResult[] = [];
  for (const artifact of paths) {
    const fullPath = join(cwd, artifact);
    if (!existsSync(fullPath)) {
      results.push({ artifact, valid: false, errors: [`Required Living Doc not found: '${artifact}'.`] });
      continue;
    }
    const check = validateLivingDoc(readFileSync(fullPath, "utf-8"), fullPath);
    results.push({ artifact, valid: check.valid, errors: check.errors });
  }
  return { passed: results.every((r) => r.valid), results };
}
