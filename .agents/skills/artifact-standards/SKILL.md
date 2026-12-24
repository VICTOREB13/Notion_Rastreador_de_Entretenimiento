---
name: artifact-standards
description: >-
  Manage organic Living Docs in standard Markdown under artifacts/ (project_overview.md, architecture.md,
  CHANGELOG.md, and conditional api_spec.md / design_system.md) compatible with GitHub, Obsidian and Quartz
  while keeping deltas (tasks, plans, audits, releases) natively in GitHub.
auto_load_skills:
  - mdxcn
permissions:
  browser: false
  terminal: false
  file_system: read_write
---

# Organic Living Docs Standard (artifact-standards)

Estándar ligero y orgánico para documentación viva en `artifacts/`, compatible simultáneamente con GitHub, Obsidian y Quartz (sin burocracia de deltas ni esquemas rígidos).

> **Idioma:** redactar siempre la documentación viva del proyecto en **español**.

## Modelo de Living Docs (Opción B+C)

1. **Base obligatoria (3 archivos):**
   - `artifacts/project_overview.md`: visión, alcance actual e índice con enlaces relativos.
   - `artifacts/architecture/architecture.md`: `stack_pack`, topología macro, fronteras de módulos y ADRs.
   - `artifacts/CHANGELOG.md`: trazabilidad histórica por versión (Keep a Changelog).
2. **Condicionales orgánicos (crear solo si el proyecto los necesita):**
   - `artifacts/architecture/api_spec.md` (y opcionalmente `artifacts/architecture/api/<dominio>.md` cuando supere ~10–15 endpoints): únicamente si el proyecto expone API HTTP/RPC (`lint:contracts`).
   - `artifacts/architecture/design_system.md`: únicamente si el proyecto tiene interfaz UI.
   - `artifacts/CHANGELOG_v<N>.md`: archivo histórico opcional/recomendado al cerrar una versión mayor (`1 -> 2`).
3. **Cero deltas en git:** tareas → GitHub Issues; planes → Milestones; auditorías y Walk en vivo → PRs + CI; releases → GitHub Releases (`--generate-notes`).
4. **Markdown estándar:** enlaces relativos (`./architecture/architecture.md`) y diagramas **`mermaid` permitidos** (ASCII con `mdxcn` sigue disponible de forma opcional). Prohibidos `file:///` y placeholders `[[PLANTILLA_*]]`.
5. **Frontmatter plano (Obsidian/Quartz):** iniciar en línea 1 (`---`...`---`) con propiedades planas (`title`, `tipo`, `estado`, `fecha` `YYYY-MM-DD`, `tags` máximo **10**).
6. **Esqueletos ligeros por `tipo`:** consultar [`references/skeletons.md`](references/skeletons.md) para respetar las secciones `##` mínimas de cada Living Doc (`overview`, `arquitectura`, `changelog`, y condicionales `api_spec` / `design_system`).
7. **Autoría en Orca:** `W1 Builder` nunca edita prosa narrativa ni `CHANGELOG.md` (solo actualiza `api_spec.md` o `api/<dominio>.md` si cambia endpoints); el Orquestador o `W3 Release Scribe` actualiza Living Docs y `CHANGELOG.md` al cerrar Milestones o Releases.
8. **Validación:** ejecutar `bun run test:artifacts` (o `--changed --base <ref>` en local para validar solo el diff) para verificar frontmatter, enlaces y secciones `##` mínimas de cada `tipo`.
