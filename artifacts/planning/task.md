---
tipo: task_list
proyecto: Notion_Rastreador_de_Entretenimiento
iteracion: v2.7.0
estado: activo
fecha: 2026-11-28
tags: [proyecto, task_list, entretenimiento, vsa, tdd, nextjs]
---

# Checklist de Tareas: Modernización Web Integral (v2.7.0)

> **Instrucción para Capacidades VE-CORE:** Marcar con `[x]` al completar cada tarea. Formato obligatorio: ``- [ ] ([capacidad-ve-core]) [slice] Descripción concisa :: Verify: `[comando nativo]```.
> **Referencia de Planes:** [[PRJ_Notion_Rastreador_de_Entretenimiento_implementation_plan|Plan de Implementación v2.7.0]] | [[PRJ_Notion_Rastreador_de_Entretenimiento_design_system|Sistema de Diseño]]

## Tareas Pendientes (Iteración v2.7.0 - Modern Web Guidance)

### Fase 1: Especificación SDD y Contratos de Plataforma
- [x] (orchestration-planning) [architecture] Validar paridad de 24 contratos SDD y alinear `design_system.md` con tokens modernos :: Verify: `bun run validate`

### Fase 2: Construcción Guiada por TDD (`stack-enterprise` / `test-craft`)
- [x] (test-craft) [web-ui] Añadir pruebas TDD en `apps/web/tests/web.test.ts` para `viewport`, View Transitions CSS, `scrollbar-color`, `<dialog>`, `popover="auto"`, roving tabindex, `<article>::after`, `<search>` y `toSorted()` :: Verify: `bun test apps/web/tests/web.test.ts`
- [x] (stack-enterprise) [web-theming] Exportar `viewport: Viewport` en `layout.tsx`, sincronizar `colorScheme` en `theme.tsx` y reparar `::view-transition-new(root)` + `@keyframes vt-expand` en `globals.css` :: Verify: `bun run typecheck`
- [x] (stack-enterprise) [web-theming] Reemplazar `::-webkit-scrollbar` por `scrollbar-color` + `scrollbar-width` W3C con respaldo `@supports`, y migrar fondo fijo `body` a `body::before` GPU en `globals.css` :: Verify: `bun run web:build`
- [x] (stack-enterprise) [web-modals] Migrar `DialogModal.tsx` a `<dialog>` nativo Top Layer (`showModal()`, `useId()`, `overscroll-behavior: contain`) y unificar `ItemDetailModal.tsx` eliminando `modalStack` y bloqueo de `body` :: Verify: `bun test apps/web/tests/web.test.ts`
- [x] (stack-enterprise) [web-filters] Promover menú de `CustomSelect.tsx` a Top Layer con `popover="auto"`, CSS Anchor Positioning y navegación de teclado (`ArrowUp`/`ArrowDown`/`aria-activedescendant`) :: Verify: `bun test apps/web/tests/web.test.ts`
- [x] (stack-enterprise) [web-filters] Implementar *roving tabindex* (`ArrowLeft`/`ArrowRight`) en `SpringSegmentedControl.tsx` y reducir mediciones imperativas de layout :: Verify: `bun test apps/web/tests/web.test.ts`
- [x] (stack-enterprise) [web-catalog] Convertir `SpotlightCard.tsx` a raíz `<article>`, aplicar botón estirado `.card-action::after` en `GameCard.tsx`/`MovieCard.tsx` y añadir `decoding="async"` en `<img>` :: Verify: `bun test apps/web/tests/web.test.ts`
- [x] (stack-enterprise) [web-catalog] Envolver buscador de `CatalogHeader.tsx` en `<search role="search">` (`type="search"`, `enterKeyHint="search"`), migrar `ScrollToTop.tsx` a `IntersectionObserver` y usar `toSorted()` en `page.tsx` :: Verify: `bun test apps/web/tests/web.test.ts`

### Fase 2B: Sincronización Bidireccional Notion SSoT, Resiliencia Docker/HDD y Seguridad Next.js
- [x] (vsa-contracts) [sync] Preservar `lastSyncAt` en `game.repository.ts`, añadir lookback de 2 min en `notion-sync.service.ts` y `forceFullSync` por defecto en `POST /api/sync/notion` :: Verify: `bun test packages/server/tests/notion-sync.test.ts`
- [x] (vsa-contracts) [sync] Empujar sesiones locales, estado `"Jugando"` y `steam-auto-*` hacia Notion en `steam-notion-sync.service.ts` + disparo automático desde `SteamLiveService`, `PlaytimeTrackerService` y `DaemonScheduler` :: Verify: `bun test packages/server/tests/steam-notion-sync.test.ts`
- [x] (stack-enterprise) [web-ui] Añadir botón `"Sync Notion"` en header de `page.tsx` y clarificar controles `"Enviar a Notion"` / `"Traer de Notion"` en `TelemetryModal.tsx` :: Verify: `bun test apps/web/tests/web.test.ts`
- [x] (stack-enterprise) [infra] Implementar `waitForDatabase` con backoff en `client.ts`, `GET /healthz` resiliente en `app.ts`/`index.ts`, reintentos en `docker-entrypoint.sh`, `docker-compose.yml` (`start_period: 120s`) y proxy `route.ts` :: Verify: `bun test packages/database/tests/database.test.ts`
- [x] (stack-enterprise) [security] Actualizar `next` a `^16.4.6` en `apps/web/package.json` y validar build de producción sin `SecurityFatalError` :: Verify: `bun run web:build`

### Fase 3: Quality Gate & Auditoría ODD
- [x] (quality-gate) [quality] Ejecutar pirámide de 3 niveles (`bun test`, `bun run typecheck`, `bun run web:build`, `bun run validate`, `bun run score:skills` 100/100) y auditoría interactiva Playwright MCP (<800 nodos DOM), sellando `audit_report.md` :: Verify: `bun run check:all`

### Fase 4: Release Engineering
- [x] (release-pipeline) [release] Actualizar versión a `2.7.0` en manifiestos, registrar notas en `changelog_v1.md`, extraer `dist/RELEASE_NOTES.md` por regex y publicar tag `v2.7.0` vía `gh release create` :: Verify: `bun run validate`

---

## Historial de Hitos Cerrados
- [x] (release-pipeline) [v2.6.1] Barra unificada de filtros de 2 niveles, selector buscable de géneros, filtro de rangos de fechas, poda de >2,000 LoC y tag `v2.6.1` :: Verify: `bun test`
- [x] (release-pipeline) [v2.6.0] Sincronización Notion ➔ App (`POST /api/sync/notion`), corrección de barra de estados/búsqueda, simetría KPIs y navegación Header-First :: Verify: `bun test`
- [x] (release-pipeline) [v2.5.0] Hero Contextual, analítica de cinefilia, enriquecimiento IA masivo (`POST /api/enrich/batch`), snapshot JSON y resiliencia de reverse proxy :: Verify: `bun test`

---

## Referencias
- [[PRJ_Notion_Rastreador_de_Entretenimiento_implementation_plan|Plan de Implementación]]
- [[PRJ_Notion_Rastreador_de_Entretenimiento_architecture|Arquitectura del Sistema]]
- [[PRJ_Notion_Rastreador_de_Entretenimiento_design_system|Sistema de Diseño]]
