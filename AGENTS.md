# Protocolo de Orquestación VE-CORE v2 (SDD + TDD + ODD)

Este workspace opera bajo **VE-CORE v2 (Victor Engineer Core)**: Monolito Modular + Vertical Slice Architecture (VSA) + Micro-MVC, triángulo **SDD + TDD + ODD**, pirámide de testing de 3 niveles, entrega verificada con **Walk en vivo** (`verify`), Stack Packs modulares e infraestructura nativa de GitHub.

## 1. Orquestación Orca y Roles

- **Orquestador (Neon / Carbon):** diseña, planifica (Issues/Milestones en GitHub y Living Docs orgánicos) y delega la ejecución vía **Orca CLI**. No escribe código de producción en el chat raíz.
- **Despacho de worker aislado:**
  `orca worktree create --name <dominio>` + `orca orchestration worker-start --worktree name:<dominio> --agent opencode --model opencode/deepseek-v4.1-flash-free`
- **Regla de No-Polling:** en Orca se despacha una vez y se espera la notificación del sistema. Prohibido sondear en bucle el estado de un worker o de un terminal.
- **Topología de 3 Roles:**
  - **W1 Builder:** implementa el slice, el código y los tests co-localizados en su worktree aislado.
  - **W2 Live-Walker:** ejecuta el Walk en vivo del flujo real y devuelve `PASS`, `FAIL`, `NOT WALKABLE` o `needs-human`.
  - **W3 Risk Reviewer & Release Scribe:** audita el riesgo del diff, revisa contratos y redacta notas/artefactos cuando aplica.
- **Dimensionamiento y Paralelismo Dinámico (DAG Fan-Out):**
  - Antes de despachar, el Orquestador analiza las dependencias entre archivos y slices para decidir cuántos workers lanzar.
  - **Paralelismo horizontal (N worktrees):** cuando existen `N` slices, módulos o PRs independientes sin archivos compartidos, crear `N` worktrees (`orca worktree create`) y despachar `N` builders (`W1-1..W1-N`) en paralelo.
  - **Secuencial cuando hay acoplamiento:** si un cambio toca archivos acoplados (p. ej. `package.json` o el mismo contrato/módulo), asignar `1` builder y correr **W2 Live-Walker + W3 Risk Reviewer siempre en paralelo** sobre su commit.
  - **Profundidad de delegación (tope = 1 nivel de escritura):** el Orquestador coordina el DAG de worktrees y merges; los workers pueden delegar solo lecturas/búsquedas acotadas si su entorno lo permite, pero NO abren worktrees ni PRs anidados por cuenta propia (evita explosión de cuota y conflictos).
- **Capacidades (`.agents/skills/`):** `verify`, `quality-gate`, `test-craft`, `artifact-standards`, `vsa-contracts`, `refactor-untangle`, `release-pipeline`, `mdxcn`.
- **Stack Packs (`.agents/skills/`):** `stack-go` (Go Puro/MCP/Laravel Go), `stack-rust` (GPUI/nsh/Axum/Laravel Rust), `stack-enterprise` (React/Inertia/Next.js/Bun/Chromium+Sharp; Hono/Prisma puntual), `stack-mobile` (Flutter/Dart/SQLite WAL).
- *Nota:* Los bloques `autoload_skills` / `auto_load_skills` en documentación son referencias declarativas de lectura recomendada, no un mecanismo automático de carga.

## 2. Jerarquía de Código y Límite LoC
- **Macro:** Monolito Modular unificado (sin microservicios innecesarios; tipado compartido extremo a extremo).
- **Meso:** Vertical Slice Architecture (`src/features/[slice]/` o `lib/features/[slice]/`) sin acoplamiento lateral y con tests co-localizados.
- **Micro:** Micro-MVC por slice (`[slice].view.tsx`, `[slice].route.ts`, `[slice].schema.ts`, `[slice].service.ts`, `[slice].test.ts`).
- **LoC Budget:** máximo **500 LoC** por archivo general; máximo **300 LoC** en slices VSA y vistas UI.

## 3. Directiva Anti-Slop de Microcopy (Plain Language)
- **Prohibidos en UI:** *"holístico"*, *"sinergia"*, *"paradigma"*, *"vanguardia"*, *"viaje digital"*, *"desbloquea el potencial"*, *"solución integral"*, *"catalizador"*, *"experiencia transformadora"*, *"empoderamiento"*, *"revolucionario"*.
- **Encabezados:** ≤ 5 palabras directas. **Subtítulos:** ≤ 1 línea. **CTA:** 1–2 palabras físicas (*"Guardar"*, *"Eliminar"*). **Errores:** 1 frase clara sin jerga.

## 4. Triángulo SDD + TDD + ODD & Pirámide de 3 Niveles
1. **SDD Orgánico:** En proyectos con API HTTP/RPC, formalizar endpoints en `artifacts/architecture/api_spec.md` (o en `artifacts/architecture/api/<dominio>.md` en modo particionado cuando supera ~10–15 endpoints) y auditar paridad con `bun run lint:contracts [--slice nombre] [--allow-missing]`. Fronteras de dominio y ADRs en `architecture.md`. En proyectos CLI/librería sin API, SDD se omite orgánicamente.
2. **TDD:** Tests co-localizados (`[slice].test.ts`, `[slice]_test.dart`) escritos antes o a la par de la lógica (`bun test` / `flutter test` < 500ms).
3. **ODD:** Logs estructurados, cero N+1, presupuesto DOM (**<800 óptimo, 800–1399 advertencia, ≥1400 fatal**) y cero errores en consola.
- **Pirámide:** N1 Unit/SDD (<500ms, pre-commit) → N2 Smoke headless (2–4s) → N3 Auditoría ODD (`playwright` MCP / Golden Tests en PR/Release).

## 5. Flujo de Entrega Obligatorio y Walk en Vivo (`verify`)

`Construir -> Walk en vivo [PASS | FAIL | NOT WALKABLE] -> PR -> Checks -> Merge`

- **Construir:** W1 implementa el slice y ejecuta `bun run check:all` en local.
- **Walk en vivo:** recorrido real extremo a extremo antes de abrir el PR. Veredictos:
  - `PASS`: recorrido ejecutado con evidencia de comandos, código de salida y rutas/UI o contratos verificados.
  - `FAIL`: fallo detectado; el flujo vuelve a Construir y no se abre el PR.
  - `NOT WALKABLE`: cambio sin superficie ejecutable (solo documentación o plantillas), justificado explícitamente.
  - `needs-human`: la verificación requiere intervención o decisión humana; se escala al coordinador.
- **Independencia:** en cambios `risk:tier-1` o `risk:tier-2`, el Walk lo ejecuta un worker independiente (`W2 Live-Walker` vía `orca orchestration worker-start`); el builder no se auto-aprueba.
- **PR, Checks y Merge:** el PR declara el veredicto del Walk y `Closes #N`; CI ejecuta `bun run check:all` (incluye la validación completa de Living Docs); el merge exige Walk aprobado y checks en verde.

## 6. Infraestructura Nativa de GitHub
- **Milestones e Issues:** crear milestone con `gh api repos/{owner}/{repo}/milestones -f title=<nombre>` e issues con `gh issue create --milestone <nombre>` usando la Issue Form `.github/ISSUE_TEMPLATE/slice.yml`.
- **Riesgo:** cada issue y PR declara `risk:tier-0`, `risk:tier-1` o `risk:tier-2`.
- **Labels de Walk:** `walk:pass`, `walk:fail`, `walk:not-walkable` y `needs-human`.
- **Code Owners:** `.github/CODEOWNERS` revisa `/.github/`, `/AGENTS.md`, `/.agents/scripts/` y `/.agents/skills/`.
- **PR Template:** `.github/PULL_REQUEST_TEMPLATE.md` con issue, milestone, riesgo, evidencia del Walk y checklist.
- **CI Endurecido:** `.github/workflows/harness-ci.yml` corre en `pull_request`, `push` a `main` y `merge_group`, con `permissions: contents: read`, `concurrency` cancelable (`cancel-in-progress` solo en `pull_request`) y `bun run check:all` (validación completa de Living Docs); `--changed --base <ref>` es un comando local opcional.

## 7. Pipeline Determinista de Release (`release-pipeline`)
1. **Quality Gate Pre-Build:** `bun run check:all` (`score:skills >= 90`) y Walk en vivo `PASS` en los PRs del Milestone.
2. **Inspección Diferencial:** `git log` y PRs mergeados desde el último tag.
3. **Bump Sincronizado:** actualizar versión semántica en manifiestos (`package.json`, `pubspec.yaml`).
4. **Living Docs (`W3`):** actualizar `artifacts/CHANGELOG.md` (`## [X.Y.Z] - YYYY-MM-DD`), `project_overview.md` y `architecture.md` si cambió alcance o arquitectura. Al saltar de versión mayor (`1 -> 2`), archivar la serie previa en `artifacts/CHANGELOG_v<N>.md` es recomendado/opcional.
5. **Notas & Tag:** si hay binarios empaquetados, generar `dist/RELEASE_NOTES.md` con SHA-256; commit `chore(release): vX.Y.Z` y tag `git tag -a vX.Y.Z -m "Release vX.Y.Z"`.
6. **Publicación:** `gh release create vX.Y.Z --generate-notes --title "Release vX.Y.Z"` (o adjuntando `dist/*` y `--notes-file dist/RELEASE_NOTES.md`).

## 8. Convenciones de Trabajo
- **Ramas y Worktrees:** rama secuencial `feat/issue-[id]` o `agent/[dominio]`; concurrencia real con `orca worktree create --name <dominio>`.
- **Conventional Commits:** `feat(slice):`, `fix(slice):`, `test(quality):`, `chore(release):`, referenciando el issue (`Refs #N` / `Closes #N`).
- **Anti-Loop:** máximo 2 reintentos ante fallas consecutivas; luego pausa obligatoria y análisis de causa raíz.
- **Causa Raíz:** `quality-gate` clasifica **Code Defect** vs **Infra/Config Defect** en la revisión del PR.

## 9. Living Docs Orgánicos (Opción B+C) vs. Deltas en GitHub
- **Base obligatoria (3 archivos en Markdown estándar, Mermaid permitido):** `artifacts/project_overview.md`, `artifacts/architecture/architecture.md` (`stack_pack` obligatorio) y `artifacts/CHANGELOG.md` (trazabilidad histórica; versiones mayores anteriores se archivan de forma recomendada/opcional en `artifacts/CHANGELOG_v<N>.md`).
- **Condicionales orgánicos:** `artifacts/architecture/api_spec.md` (particionable en `artifacts/architecture/api/<dominio>.md` cuando supera ~10–15 endpoints; `lint:contracts` escanea ambos) y `artifacts/architecture/design_system.md` (solo si hay UI).
- **Planes e implementación en 3 capas (cero deltas en git):** Milestones (plan macro) → GitHub Issues con `slice.yml` (checklist por slice, 1 worktree por issue) → Plan Mode / `--spec-file` en `_workspace/` (táctico efímero); auditoría/Walk → PRs + CI; releases → GitHub Releases.
- **Autoría en Orca:** `W1 Builder` nunca edita `CHANGELOG.md` ni redacta prosa narrativa (solo toca `api_spec.md` o `api/<dominio>.md` si cambia endpoints); el Orquestador o `W3 Release Scribe` actualiza Living Docs y `CHANGELOG.md` al cerrar Milestones/Releases. `.github/workflows/sync-docs.yml` sincroniza solo Living Docs hacia Obsidian/Quartz.
- **Validación:** `bun run test:artifacts` valida los Living Docs presentes: frontmatter plano compatible con Obsidian/Quartz (`tags <= 10`), secciones `##` mínimas por `tipo`, ausencia de `file:///` y placeholders `[[PLANTILLA_*]]`, y enlaces relativos en formato `.md`; `--changed` limita la validación al diff del PR.

## 10. MCP & Tool Guidance
- **`fastsh`:** shell preferente en Windows sobre PowerShell cuando esté disponible.
- **`context7`:** consultar SIEMPRE la última versión estable y docs vigentes de frameworks/librerías externas antes de programar o instalar paquetes; prohibido asumir versiones o fijarlas en skills y documentos.
- **`playwright`:** Nivel 3 ODD (presupuesto DOM, consola, flujos E2E).
- **`x18n`:** auditoría tipada de traducciones (`bunx @x18n/cli mcp`).
