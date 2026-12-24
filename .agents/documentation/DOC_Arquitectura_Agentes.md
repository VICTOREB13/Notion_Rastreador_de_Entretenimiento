---
tipo: documentacion
estado: activo
version: VE-CORE v2
tags:
  - agentes
  - documentacion
  - sdlc
  - sdd
  - tdd
  - odd
  - vsa
  - walk-en-vivo
  - orca
  - github
---

# Ecosistema de Agentes: Arquitectura VE-CORE v2

Guía de flujo y topología del sistema multiagente **VE-CORE v2 (Victor Engineer Core)** integrado con **Orca**, **OpenCode** y GitHub CLI (`gh`): triángulo **SDD + TDD + ODD**, **Vertical Slice Architecture (VSA)**, pirámide de 3 niveles y **Walk en vivo** (`verify`).

---

## 1. Topología de Roles en Orca

| Rol | Responsabilidad | Salida |
| :--- | :--- | :--- |
| **Orquestador (Neon / Carbon)** | Diseña, planifica y delega. No escribe código de producción. | Issues/Milestones en GitHub, `architecture.md` |
| **W1 Builder** | Implementa slice, código y tests co-localizados en worktree aislado. | Diff, `api_spec.md` o `api/<dominio>.md` (si hay endpoints), `bun run check:all` |
| **W2 Live-Walker** | Recorre el flujo real de extremo a extremo. | Veredicto `PASS` / `FAIL` / `NOT WALKABLE` / `needs-human` + evidencia |
| **W3 Risk Reviewer & Release Scribe** | Audita riesgo del diff y actualiza Living Docs en releases. | Revisión de riesgo en PR, actualización de Living Docs y `RELEASE_NOTES.md` |

Despacho de workers: `orca worktree create --name <dominio>` + `orca orchestration worker-start --worktree name:<dominio> --agent opencode --model opencode/deepseek-v4.1-flash-free`.

**Regla de No-Polling:** se despacha una vez y se espera la notificación del sistema.

**Paralelismo Dinámico (DAG Fan-Out):**
- **Slices disjuntos (`N` worktrees):** cuando hay `N` slices o PRs independientes sin archivos compartidos, el Orquestador lanza `N` builders (`W1-1..W1-N`) en paralelo sobre `N` worktrees aislados.
- **Cambios acoplados (`1` builder + `W2/W3` en paralelo):** si el cambio toca archivos compartidos, se usa `1` builder y se despachan **W2 Live-Walker + W3 Risk Reviewer siempre en paralelo** sobre su commit.
- **Tope de profundidad (1 nivel de escritura):** solo el Orquestador abre worktrees y coordina merges; los workers pueden delegar lecturas/búsquedas acotadas, pero no crean sub-worktrees ni PRs anidados.

```text
+--- [ ORCA ROLES & FLOW ] --------+
| orquestador  -> w1 builder       |
|              -> w2 walker        |
|              -> w3 reviewer      |
| walk: pass | fail | not-walkable |
|       | needs-human              |
+----------------------------------+
```

---

## 2. Ciclo de Entrega

```text
+--- [ DELIVERY FLOW ] ---+
| construir               |
|   -> walk en vivo       |
|   -> pr                 |
|   -> checks             |
|   -> merge              |
+-------------------------+
```

1. **Requerimiento:** issue creado con la Issue Form `.github/ISSUE_TEMPLATE/slice.yml`, declarando `risk:tier-0|1|2`.
2. **Plan y Fronteras:** el Orquestador aplica YAGNI, desglosa el Milestone en Issues de GitHub y delega en W1 (sin archivos `task.md` o `implementation_plan.md` en git).
3. **Construir (W1):** slice co-localizado en `src/features/[slice]/` (`[slice].route.ts`, `.schema.ts`, `.service.ts`, `.test.ts`) con límite `< 300 LoC`; ejecuta `bun run check:all` (solo toca `api_spec.md` o `api/<dominio>.md` si cambia endpoints).
4. **Walk en vivo (W2):** en `risk:tier-1` y `risk:tier-2` lo ejecuta un worker independiente; el builder no se auto-aprueba.
5. **PR:** declara `Closes #N`, milestone, tier de riesgo, veredicto y evidencia del Walk.
6. **Checks:** `.github/workflows/harness-ci.yml` ejecuta `bun run check:all` (validación completa de Living Docs incluida); `--changed --base <ref>` queda como comando local opcional.
7. **Merge y Release:** con Walk aprobado y checks en verde. `W3` actualiza Living Docs si aplica, `release-pipeline` publica vía `gh release create --generate-notes` y `sync-docs.yml` exporta Living Docs a Obsidian/Quartz.

---

## 3. Skills, Stack Packs y Gobernanza

- **Capacidades:** `verify`, `quality-gate`, `test-craft`, `artifact-standards`, `vsa-contracts`, `refactor-untangle`, `release-pipeline`, `mdxcn`.
- **Stack Packs:** `stack-go`, `stack-rust`, `stack-enterprise`, `stack-mobile`.
- **Living Docs Orgánicos (`artifacts/`):** base obligatoria `project_overview.md`, `architecture.md` y `CHANGELOG.md`; condicionales `api_spec.md` (o `api/<dominio>.md` en modo particionado, si hay API) y `design_system.md` (si hay UI). Deltas 100% en GitHub (Issues, Milestones, PRs, Releases).
- **Etiquetas de Walk en GitHub:** `walk:pass`, `walk:fail`, `walk:not-walkable`, `needs-human`.
- **MCP Guidance:** `fastsh` (shell preferente en Windows), `context7` (última versión estable y docs vigentes; prohibido fijar versiones en skills/docs), `playwright` (Nivel 3 ODD) + `sharp` (renderizado HTML/CSS-to-image/PDF), `x18n` (i18n).

---

## Referencias
- [AGENTS.md](../../AGENTS.md)
- [DOC_Stacks_Tecnologicos.md](DOC_Stacks_Tecnologicos.md)
