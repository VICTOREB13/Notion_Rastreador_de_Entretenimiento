---
tipo: implementation_plan
proyecto: Notion_Rastreador_de_Entretenimiento
iteracion: v2.7.0
estado: activo
fecha: 2026-11-28
tags: [proyecto, implementation_plan, entretenimiento, sdd, tdd, nextjs]
---

# 🎯 Plan de Implementación: Modernización Web Integral (`modern-web-guidance` v2.7.0)

> **Instrucción para `orchestration-planning` (Orquestador Principal):** Hoja de ruta técnica bajo la **Arquitectura VE-CORE (Victor Engineer Core)** para implementar las mejoras de plataforma web moderna (HTML/CSS/DOM/Accesibilidad/Core Web Vitals) auditadas en `apps/web`, cumpliendo el principio YAGNI y cero dependencias externas innecesarias.
> **Principio YAGNI & SDD:** Toda modificación nace alineada a los contratos en [[PRJ_Notion_Rastreador_de_Entretenimiento_design_system|Sistema de Diseño]] y [[PRJ_Notion_Rastreador_de_Entretenimiento_api_spec|Especificación de API]] con validación TDD previa.

---

## 🎯 Objetivo de la Iteración

Modernizar la capa frontend (`apps/web`) hacia estándares **Baseline W3C/WHATWG** y **Next.js 16**: reparar la animación circular de **View Transitions** en modo oscuro/claro, declarar el contrato `Viewport`, estandarizar **scrollbars W3C**, migrar modales al **Top Layer nativo (`<dialog>`)**, elevar menús desplegables con **Popover API + CSS Anchor Positioning**, corregir la accesibilidad **WCAG 2.1 AA** en tarjetas (`<article>` + botón estirado `::after`) y controles segmentados (*roving tabindex*), optimizar composición GPU en scroll y adoptar semántica HTML moderna (`<search>`, `decoding="async"`, `toSorted()`).

---

## 🛠️ Fases de Ejecución (VE-CORE)

```
+----------------- [ TIMELINE: ITERATION PHASES ] -----------------+
|                                                                  |
|  ●  01  Fase 1: Especificacion SDD y Tokens de Plataforma         |
|     │   - Alinear design_system.md (color-scheme, dialog, popover)|
|     │   - Confirmar paridad 24/24 en lint_contracts.ts           |
|     ▼                                                            |
|  ●  02  Fase 2: Construccion TDD (stack-enterprise + test-craft) |
|     │   - P0: View Transitions CSS, Viewport Next.js, Scrollbars |
|     │   - P1: <dialog>, popover="auto", tarjetas ::after, roving   |
|     │   - P2: GPU body::before, IntersectionObserver, <search>   |
|     ▼                                                            |
|  ○  03  Fase 3: Quality Gate y Auditoria ODD (quality-gate)      |
|     │   - Piramide 3 niveles + DOM < 800 + Playwright MCP WCAG   |
|     │   - SkillScorer VE-CORE 100/100 + audit_report.md PASS     |
|     ▼                                                            |
|  ○  04  Fase 4: Release Engineering (release-pipeline)           |
|         - Bump 2.7.0 + extraccion regex desde changelog_v1.md    |
|         - Tag v2.7.0 + gh release create con dist/RELEASE_NOTES  |
|                                                                  |
+------------------------------------------------------------------+
```

### Fase 1: Especificación SDD y Contratos de Plataforma Web (`orchestration-planning` / `vsa-contracts`)
1. Verificar que los cambios propuestos son estrictamente de plataforma cliente en `apps/web`, preservando intactos los 24 endpoints en [[PRJ_Notion_Rastreador_de_Entretenimiento_api_spec|Especificación de API]] (`bun run lint:contracts`).
2. Confirmar la especificación de tokens de plataforma (`color-scheme`, `scrollbar-color`, `::view-transition-new(root)`, `<dialog>`, `popover="auto"`) en [[PRJ_Notion_Rastreador_de_Entretenimiento_design_system|Sistema de Diseño]].
3. Despachar contexto quirúrgico a subagentes ejecutores mediante `bun run pack:task --capability stack-enterprise`.

### Fase 2: Construcción Guiada por TDD (`stack-enterprise` / `test-craft` / `amicro`)
1. **Pruebas TDD Previas (Fase Red en `apps/web/tests/web.test.ts`):**
   - Definir tests unitarios y de contrato DOM/CSS para: exportación tipada `viewport` en `layout.tsx`, keyframes `vt-expand` y `scrollbar-color` en `globals.css`, semántica `<dialog>` + `useId()` en `DialogModal.tsx`, atributo `popover="auto"` y navegación por flechas en `CustomSelect.tsx`, *roving tabindex* en `SpringSegmentedControl.tsx`, raíz `<article>` + `.card-action::after` en tarjetas, landmark `<search>` y uso de `toSorted()` en `page.tsx`.
2. **Prioridad P0 — Theming, Viewport, View Transitions y Scrollbars W3C:**
   - En `apps/web/src/app/layout.tsx`: exportar `export const viewport: Viewport = { colorScheme: "light dark", themeColor: [...] }` removiendo hardcoding innecesario.
   - En `apps/web/src/app/globals.css`: declarar `color-scheme: light dark` en `:root` (`.dark` / `.light`), añadir reglas completas para `::view-transition-old(root)` / `.vt-active::view-transition-new(root)` con `@keyframes vt-expand` para reparar la transición circular de [`theme.tsx`](apps/web/src/lib/theme.tsx), y reemplazar `::-webkit-scrollbar` por `scrollbar-color` + `scrollbar-width: thin` con `@supports not (scrollbar-color: auto)`.
   - En `apps/web/src/lib/theme.tsx`: sincronizar `root.style.colorScheme = active`.
3. **Prioridad P1 — Modales `<dialog>`, Desplegables `popover="auto"`, Tarjetas `<article>` y Roving Tabindex:**
   - En `apps/web/src/components/ui/DialogModal.tsx`: migrar a `<dialog ref={dialogRef} aria-labelledby={titleId}>` usando `showModal()` y `useId()`, eliminando `modalStack`, z-index manual, listener manual de `Escape` y mutación de `document.body.style.overflow`. Contener scroll vía CSS (`dialog:modal { overscroll-behavior: contain; } dialog::backdrop { ... }`).
   - En `apps/web/src/components/detail/ItemDetailModal.tsx`: consolidar sobre `DialogModal` eliminando el overlay duplicado independiente.
   - En `apps/web/src/components/ui/CustomSelect.tsx`: promover lista de opciones con `popover="auto"` al Top Layer y posicionar con CSS Anchor Positioning (`position-anchor`, `position-area: block-end span-inline-end`, `position-try-fallbacks: flip-block, flip-inline`) más fallback `@supports`, añadiendo navegación de teclado `ArrowDown`/`ArrowUp`/`Enter` y `aria-activedescendant`.
   - En `apps/web/src/components/ui/SpringSegmentedControl.tsx`: implementar *Roving tabindex* (`tabIndex={isSelected ? 0 : -1}`) con flechas `ArrowLeft`/`ArrowRight` y evaluar reducción de medición imperativa `offsetLeft` vía CSS Anchor Positioning / View Transitions.
   - En `apps/web/src/components/brand/SpotlightCard.tsx`, `GameCard.tsx` y `MovieCard.tsx`: cambiar raíz interactiva a `<article>`, envolver título en `<button type="button" className="card-action">` y aplicar estirado CSS (`:has(.card-action)` + `.card-action::after`) elevando enlaces/badges secundarios con `z-index: 1`.
4. **Prioridad P2 — GPU Background, Scroll Centinela, Landmark `<search>` e Inmutabilidad:**
   - En `apps/web/src/app/globals.css`: retirar `background-attachment: fixed` y `overflow-x: hidden` de `body`, trasladando el fondo fijo a pseudoelemento GPU `body::before` (`position: fixed; inset: 0; pointer-events: none; z-index: -1`).
   - En `apps/web/src/components/layout/ScrollToTop.tsx`: reemplazar listener continuo por frame con un centinela DOM observado vía `IntersectionObserver` (`300px`).
   - En `apps/web/src/components/catalog/CatalogHeader.tsx`: envolver input en `<search role="search">` con `type="search"`, `inputMode="search"` y `enterKeyHint="search"`.
   - En `apps/web/src/app/page.tsx`: reemplazar `[...games].sort(...)` por `games.toSorted(...)`.
   - En `GameCard.tsx`, `MovieCard.tsx` e `ItemDetailModal.tsx`: añadir `decoding="async"` en etiquetas `<img>`.

### Fase 2B: Sincronización Bidireccional Real (App/Steam ➔ Notion SSoT), Resiliencia Docker/HDD y Seguridad Next.js (`vsa-contracts` / `stack-enterprise`)
1. **Sincronización Real hacia Notion al Jugar y en Daemon (`packages/database`, `packages/server`):**
   - **No contaminar `lastSyncAt` localmente (`game.repository.ts`):** `updatePlaytime()` y `updateStatus()` dejan intacto `lastSyncAt` salvo cuando `playtimeNotion` es sincronizado, evitando que el guardia anti-loop descarte ediciones reales en Notion.
   - **Lookback de Marca de Agua (`notion-sync.service.ts`):** Ventana de seguridad de 2 minutos (`WATERMARK_LOOKBACK_MS = 120_000`) sobre `last_edited_time` y persistencia de `page.lastEditedTime` como `lastSyncAt` para capturar ediciones dentro del mismo minuto en Notion SSoT; `POST /api/sync/notion` ejecuta reconciliación completa por defecto (`forceFullSync: true`).
   - **Push Inmediato + Daemon Bidireccional (`steam-notion-sync.service.ts`, `steam-notion-payload.helper.ts`, `steam-live.service.ts`, `playtime-tracker.service.ts`, `daemon/scheduler.ts`):**
     - `DaemonScheduler.runBidirectionalSyncCycle()` ejecuta en arranque y cada ciclo periódico: (1) Pull desde Notion SSoT (`syncGames`, `syncMovies` con full sync cada 10 ciclos) y (2) Push desde Steam y cambios locales SQLite hacia Notion (`syncSteamToNotion()`).
     - `SteamToNotionSyncService` fusiona `Math.max(steamHours, localGame.playtimeForever)`, promueve `"Por Jugar" -> "Jugando"` cuando `localStatus === "Jugando"`, reconcilia registros pendientes (`steam-auto-*`, `playtimeForever > playtimeNotion`) y expone `syncGameToNotion(gameId)` vía `GET /v1/pages/:id` para sincronizar al instante cuando inicia o finaliza una sesión en vivo.
2. **Botón de Acceso Directo en UI (`apps/web/src/app/page.tsx`, `TelemetryModal.tsx`):**
   - Botón `"Sync Notion"` directo en el header (`BrandHeader` `actions`) que ejecuta push `Web/Steam ➔ Notion` seguido de reconciliación `Notion SSoT ➔ Web`, y etiquetas explícitas `"Enviar a Notion"` / `"Traer de Notion"` en `TelemetryModal.tsx`.
3. **Resiliencia en Docker ante Discos Lentos / DB No Desplegada (`client.ts`, `docker-entrypoint.sh`, `index.ts`, `app.ts`, `docker-compose.yml`, `route.ts`):**
   - `PRAGMA busy_timeout = 15000` + `waitForDatabase()` con backoff exponencial (`2s..15s`) en `@repo/database`.
   - `docker-entrypoint.sh` reintenta `prisma db push` hasta 20 veces con backoff progresivo antes de ceder el control.
   - `packages/server/src/index.ts` levanta HTTP inmediatamente (`GET /healthz` responde `503 waiting_for_db` hasta que `waitForDatabase()` completa y arranca el daemon, sin `process.exit(1)`), `docker-compose.yml` amplía `start_period: 120s` / `retries: 12`, y el proxy `route.ts` reintenta peticiones idempotentes transitorias (`GET`/`HEAD`).
4. **Parche de Seguridad Next.js (`apps/web/package.json`):**
   - Actualización de `next` a `^16.4.6` eliminando el aviso `SecurityFatalError` de `16.4.3`.

### Fase 3: Quality Gate & Auditoría ODD (`quality-gate`)
1. Ejecutar Nivel 1 y Nivel 2: `bun test`, `bun run typecheck`, `bun run web:build`, `bun run validate` y `bun run score:skills` (meta: `100 / 100 pts`).
2. Ejecutar Nivel 3 (Playwright MCP / Verificación Interactiva): validar onda expansiva de cambio de tema, cierre *light-dismiss* y teclado en `CustomSelect`, trampa de foco nativa y cierre `Escape` en `<dialog>`, navegación por teclado en tarjetas `<article>`, ausencia de errores en consola y conteo DOM `< 800` nodos.
3. Registrar dictamen `veredicto: PASS` y `puntuacion_calidad: 100` en `artifacts/audit_reports/audit_report.md`.

### Fase 4: Release Engineering y Cierre de Versión (`release-pipeline`)
1. Inspección diferencial (`git log v2.6.1..HEAD --oneline` y `git diff`).
2. Sincronización de versión a `2.7.0` en `package.json` y `apps/web/package.json` (SSoT en `apps/web/src/lib/version.ts`).
3. Redacción de notas cuantitativas en `artifacts/planning/changelog_v1.md` y extracción automática hacia `dist/RELEASE_NOTES.md` con regex JS-compatible (`##\s*\[{clean_ver}\][^\n]*\n([\s\S]*?)(?=\n##\s*\[|$)`).
4. Commit semántico `chore(release): v2.7.0`, tag anotado `git tag -a v2.7.0 -m "Release v2.7.0"` y publicación oficial con `gh release create v2.7.0 dist/* --notes-file dist/RELEASE_NOTES.md`.
