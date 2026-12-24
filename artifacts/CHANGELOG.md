---
title: Registro de Cambios
tipo: changelog
estado: activo
fecha: 2026-12-24
tags: [proyecto, changelog, entretenimiento, semver, release]
---

# Registro de Cambios (Changelog) - Notion Rastreador de Entretenimiento

Todos los cambios notables de este proyecto se documentan siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/) y [Semantic Versioning](https://semver.org/lang/es/).

> **Serie Activa (`v3.x`):** El corte histórico inicial de la serie `v1.x` se conserva en [Changelog Histórico v1](./CHANGELOG_v1.md).

---

## [Unreleased]

---

## [3.0.0] - 2026-12-24 (Go Daemon, Notion-first SSoT, Vitrina Allo & Pure Bun Docker/CD)

### Added
- **Cutover Completo del Daemon a Go Puro (`services/daemon/`):**
  - Implementado el backend en Go puro (`CGO_ENABLED=0`) con `net/http`, `log/slog`, `modernc.org/sqlite` (WAL estricto + `SetMaxOpenConns(1)`), migraciones embebidas idempotentes (`go:embed`), `ReadinessGate` y clientes REST nativos para Notion, Steam, RAWG, TMDB, Wikipedia, HowLongToBeat y Gemini (#6).
  - Añadido flag `-healthcheck` en `services/daemon/cmd/daemon/main.go` (sonda local a `127.0.0.1:<PORT>/healthz` con timeout `3s` antes de inicializar config o SQLite), *checkpoint* `PRAGMA wal_checkpoint(TRUNCATE);` en cierre ordenado y pruebas unitarias en `main_test.go` (#5).
- **Motor Notion-first SSoT, Caché de Portadas y Coordinación (`services/daemon/internal/features/{sync,media}/`):**
  - Implementados `SyncCoordinator` (semáforo cancelable), lectura de bloques de reseñas, caché local de portadas S3 (`COVERS_DIR` + `GET /api/media/notion/:entity/:id`), protección `pendingPush` y tolerancia por ítem (#8).
- **Vitrina Web Allo Friendly Desacoplada (`apps/web/`):**
  - Integrada la tipografía variable **Allo Friendly** (`AlloVariableFriendly.woff2`), los 6 datos protagonistas en tarjetas limpias, barra de progreso segmentada optimizada, contratos de accesibilidad WCAG 2.2 AA y cliente `fetch()` nativo sin dependencias RPC del backend (#7).

### Changed
- **Cutover Docker, CI/CD Paralelo y Retiro de Paquetes Legados (#5):**
  - Reescritos `services/daemon/Dockerfile` (`FROM scratch` con `HEALTHCHECK` nativo `["/daemon", "-healthcheck"]`) y `apps/web/Dockerfile` (runner standalone sobre Bun Alpine no-root — cero Node en contenedores — con copia única y `HEALTHCHECK` BusyBox `wget`), y eliminado el bloque `rewrites()` redundante de `apps/web/next.config.mjs`.
  - Reducidos los contextos Docker con `.dockerignore` global con globs `**/` y `services/daemon/.dockerignore`.
  - Endurecido `docker-compose.yml` con rotación de logs (`json-file`), `init: true`, `security_opt: ["no-new-privileges:true"]`, `stop_grace_period`, `COVERS_DIR` y límites de memoria.
  - Eliminados los paquetes legados del servidor y la capa ORM previa, actualizados los scripts `daemon:*` en `package.json`, regenerado `bun.lock` y configurados workflows paralelos con caché y SHAs fijados en `.github/workflows/harness-ci.yml` y `.github/workflows/release.yml`.
  - Actualizados `README.md` y Living Docs (`project_overview.md`, `architecture.md` con `stack_pack: stack-go`, `design_system.md`, `api_spec.md` y particiones `api/*.md`) para reflejar la arquitectura vigente.
- **Migración Integral al Harness VE-CORE v2 (`AGENTS.md`, `.agents/`, `.github/`, `package.json`, `artifacts/`):**
  - Sincronizados `.agents/` (12 skills, `run_bun_tool.ts`, validación Living Docs y soporte de montajes Hono `.basePath().route()` en monorepo para `lint_contracts.ts`), `.github/` (`harness-ci.yml`, `sync-docs.yml`, `CODEOWNERS`, `slice.yml`, `PULL_REQUEST_TEMPLATE.md`) y scripts VE-CORE v2 en `package.json`.
  - Consolidada la documentación viva en Markdown estándar Opción B+C (`project_overview.md`, `architecture.md` con 4 ADRs y diagrama Mermaid, `design_system.md`, `api_spec.md` particionado en 5 archivos bajo `artifacts/architecture/api/`, `CHANGELOG.md` y `CHANGELOG_v1.md`) y eliminados documentos delta y diagramas legados.

### Fixed
- **Rediseño Responsivo en 2 Filas de `BrandHeader.tsx` y Separación de `statusContent` / `actions` (`apps/web/src/components/brand/BrandHeader.tsx`, `apps/web/src/app/page.tsx`):**
  - Añadida prop opcional `statusContent?: React.ReactNode` en `BrandHeaderProps` para desacoplar indicadores de estado en vivo (`LiveGamingBadge` y badge SSE `Live Sync`) de la fila de comandos (`Sync Notion`, `ThemeToggle`, `Analíticas`, `Telemetría & IA`).
  - Reestructurado el contenedor raíz a `flex-col lg:flex-row lg:items-center` con columna izquierda `min-w-0 flex-1`, `whitespace-nowrap` en eyebrow (`Personal Engineering Suite` y `Obsidian & Crimson`) y subtítulo conciso Anti-Slop, evitando la compresión vertical del `<h1>` y el eyebrow en escritorio.
- **Contraste Dual Light/Dark en `LiveGamingBadge.tsx` (`apps/web/src/components/live/LiveGamingBadge.tsx`):**
  - Añadidas variantes claras y oscuras nítidas (`bg-emerald-50/90 dark:bg-emerald-950/60`, `text-emerald-900 dark:text-emerald-200`, `text-emerald-700 dark:text-emerald-400`, `text-emerald-950 dark:text-emerald-100`, `bg-emerald-100/80 dark:bg-emerald-900/40`) garantizando legibilidad WCAG en Light Mode.
- **Aislamiento de Procesos de Test (`package.json`, `.github/workflows/harness-ci.yml`):**
  - Configurados `test:app` (`bun test ./apps`) y `test` (`bun .agents/scripts/run_bun_tool.ts test && bun test ./apps`) ejecutados vía `bun run check:all` dentro del job paralelo `web-harness`.

---

## [2.7.0] - 2026-12-01 (Modernización Web Integral W3C/WHATWG, Top Layer Nativo, Anchor Positioning y WCAG 2.1 AA)

### Added
- **Contrato `Viewport` y Prevención FOUC (`apps/web/src/app/layout.tsx`):**
  - Exportado `export const viewport: Viewport` con `colorScheme: "light dark"` y `themeColor` adaptativo (`#fafafa` claro / `#09090b` oscuro), junto a script síncrono mínimo en `<head>` para sincronizar `.dark`/`.light` y `meta[name="color-scheme"]` antes del primer pintado.
- **Animación Circular View Transitions y Scrollbars W3C (`apps/web/src/app/globals.css`, `theme.tsx`, `ThemeToggle.tsx`):**
  - Añadidas reglas `::view-transition-old(root)`, `.vt-active::view-transition-new(root)` y `@keyframes vt-expand` con soporte `@media (prefers-reduced-motion: reduce)`.
  - Corregido el ciclo de vida en `theme.tsx` moviendo el retiro de `.vt-active` de `transition.ready` a `transition.finished`, sincronizando `root.style.colorScheme = active` y escuchando eventos `storage` entre pestañas.
  - Estandarizadas las barras de desplazamiento con `scrollbar-color` y `scrollbar-width: thin` (contraste `>= 3:1` con `--scrollbar-thumb` y `--scrollbar-track`) y respaldo `@supports not (scrollbar-color: auto)`.
- **Navegación por Teclado en Selectores y Controles Segmentados:**
  - `CustomSelect.tsx` (+ `customSelectHelpers.ts`): navegación completa con `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape` y `aria-activedescendant`, saltando opciones deshabilitadas mediante `getNextEnabledOptionIndex`.
  - `SpringSegmentedControl.tsx`: *roving tabindex* (`tabIndex={0 | -1}`), navegación `ArrowLeft`/`ArrowRight`/`Home`/`End` consciente de RTL (`getNextSegmentedIndex`) y posicionamiento de píldora con CSS Anchor Positioning (`@supports (left: anchor(left))`) con respaldo `offsetLeft`.

### Changed & Refactored
- **Modales en Top Layer Nativo (`DialogModal.tsx` & `ItemDetailModal.tsx` + `ItemAiAnalysisSection.tsx`):**
  - Migrado `DialogModal.tsx` a `<dialog>` nativo con `showModal()`, `useId()`, `closedby="any"|"none"` con respaldo de puntero (`pointerdown`/`pointerup` fuera de `getBoundingClientRect()`), `overscroll-behavior: contain` en `dialog:modal` y `dialog::backdrop` (`overflow: hidden`) y animación `@starting-style` + `allow-discrete`.
  - Eliminados `modalStack`, `useModalLock`, listeners manuales de `Escape` y mutaciones a `document.body.style.overflow`. Unificado `ItemDetailModal.tsx` sobre `DialogModal` (`239` LoC).
- **Selectores en Top Layer con Popover API (`CustomSelect.tsx`):**
  - Promovida la lista de opciones a `popover="auto"` con `anchorName` / `positionAnchor` únicos por instancia (`useId()`), `position-area: block-end span-inline-end` y `position-try-fallbacks: flip-block, flip-inline` bajo `@supports (position-area: block-end)` con respaldo de coordenadas.
- **Sincronización Bidireccional Real Web/Steam ➔ Notion SSoT (`game.repository.ts`, `notion-sync.service.ts`, `notion-diff.helper.ts`, `steam-notion-sync.service.ts`, `steam-live.service.ts`, `daemon/scheduler.ts`, `page.tsx`):**
  - Eliminada la sobrescritura prematura de `lastSyncAt` en `updatePlaytime()`/`updateStatus()`; `NotionSyncService` aplica lookback de `120s` sobre `last_edited_time` y comparación estructural (`hasGameNotionDiff`/`hasMovieNotionDiff`) en ediciones dentro del mismo minuto para evitar omisiones por truncamiento `:00.000Z` de Notion.
  - `DaemonScheduler.runBidirectionalSyncCycle()` reconcilia Notion SSoT ➔ SQLite y empuja cambios locales/Steam ➔ Notion en arranque y en cada ciclo periódico; `SteamLiveService` y `PlaytimeTrackerService` disparan `syncGameToNotion(gameId)` serializado frente a `syncSteamToNotion()` (usando timestamps redondeados al minuto) al iniciar o cerrar sesiones en vivo.
  - `SteamToNotionSyncService` fusiona horas locales (`Math.max`), incluye deltas locales `< 0.5h`, promueve `"Por Jugar" -> "Jugando"`, reconcilia registros `steam-auto-*` y `POST /api/sync/notion` ejecuta reconciliación completa por defecto (`forceFullSync: true`).
  - Añadido botón `"Sync Notion"` en el header (`page.tsx`) con orden Pull Notion SSoT ➔ Push Web/Steam y limpieza de temporizador en desmontaje, más etiquetas explícitas `"Enviar a Notion"` / `"Traer de Notion"` en `TelemetryModal.tsx`.
- **Resiliencia Docker ante Discos Lentos y Parche de Seguridad Next.js (`client.ts`, `docker-entrypoint.sh`, `index.ts`, `app.ts`, `docker-compose.yml`, `route.ts`, `apps/web/package.json`):**
  - Añadido `waitForDatabase()` con backoff exponencial (`2s..15s`), verificación de esquema SQLite (`requireSchema` + fallback `prisma db push`), `PRAGMA busy_timeout = 15000`, `docker-entrypoint.sh` con 20 reintentos, compuerta `503 waiting_for_db` en `/healthz` y `/api/*` mientras SQLite inicializa, `start_period: 120s` / `retries: 12` en `docker-compose.yml` y reintentos ante `ECONNREFUSED`/`502`/`503` en el proxy Next.js.
  - Actualizado `next` de `16.4.3` a `^16.4.6` resolviendo la vulnerabilidad reportada por `SecurityFatalError`.
- **Tarjetas Semánticas `<article>`, Landmark `<search>`, `IntersectionObserver` y `toSorted()`:**
  - Convertida la raíz de `SpotlightCard.tsx` a `<article>` y aplicado el patrón de botón estirado (`<button type="button" className="card-action">` + `.card-action::after` + `:has(.card-action)`) en `GameCard.tsx` y `MovieCard.tsx`, junto con `decoding="async"` en imágenes (`GameCard.tsx`, `MovieCard.tsx`, `ItemDetailModal.tsx`).
  - Migrado el buscador de `CatalogHeader.tsx` (+ `catalogFilters.ts`) a `<search role="search">` con `type="search"`, `inputMode="search"` y `enterKeyHint="search"`.
  - Reemplazado el listener continuo de scroll en `ScrollToTop.tsx` por un centinela `IntersectionObserver` (`300px`), movido el fondo radial de `body` a capa GPU `body::before`, y sustituido `[...games].sort()` / `[...movies].sort()` por `.toSorted()` en `page.tsx`.
  - Sincronizada la versión a `2.7.0` en `package.json`, `apps/web/package.json` y Living Docs.

### Quality Gate (Verificado en el corte `v2.7.0`)
- Auditoría DOM: `443` nodos en shell estático (`< 800` óptimo) y `1,006` nodos con 12 tarjetas pobladas + Hero (`< 1,400` límite fatal); `0` errores en consola.
- Suite de pruebas: `200` tests de aplicación (`47` en `@repo/web` + `153` en `@repo/database`/`@repo/server`) y `24/24` endpoints con paridad SDD verificada.

---

## [2.6.1] - 2026-11-01 (Barra Unificada de Filtros, Selector de Géneros, Filtro de Fechas, Poda Masiva de 2,000+ LoC y Microinteracciones)

### Added
- **Selector Ergonómico y Buscable de Géneros (`CustomSelect.tsx` & `CatalogHeader.tsx`):**
  - Desplegable ergonómico con caja de búsqueda en tiempo real (`searchable`), contador de títulos por género en badges numéricos y ancho responsive (`min-w-[15rem]`) que erradica el desbordamiento horizontal de decenas de píldoras.
  - Cierre inmediato con tecla `Escape` y memoización estricta de opciones con `useMemo`.
- **Filtro Avanzado de Rangos de Fechas y Años (`DATE_RANGE_OPTIONS`):**
  - Nuevo selector desplegable con opciones: `"ALL"` (Cualquier año), `"2026"`, `"2025"`, `"2024"`, `"2020-2023"`, `"2010-2019"` y `"CLASSIC"` (Clásicos `<2010` con cota inferior `>= 1800`).
  - Funciones puras de extracción y filtrado: `getItemYears`, `isYearInDateRange` y `matchesDateRange` con soporte de `releaseYear`, `year`, `completionDate`, `startDate` y `createdAt`.
- **Botón Reactivo de Limpieza de Filtros:**
  - Botón integrado `"Limpiar filtros"` con badge numérico del total de filtros activos (`activeFiltersCount`), que restablece simultáneamente estado, género, año y búsqueda.
- **Microinteracciones y Microanimaciones Táctiles (Anti-Slop / High-Craft):**
  - Feedback táctil elástico al pulsar tarjetas: `active:scale-[0.985]` en `GameCard.tsx` y `MovieCard.tsx`.
  - Transición progresiva de carga de imágenes con shimmer y cross-fade suave (`transition-opacity duration-300`).
  - Respeto de accesibilidad con `motion-reduce:transform-none` en tarjetas y animaciones.

### Changed & Refactored
- **Reestructuración Cohesiva de la Barra de Herramientas (`CatalogHeader.tsx`):**
  - Diseño de 2 niveles simétricos:
    - **Fila Principal:** `SpringSegmentedControl` de categorías a la izquierda; selector de ordenamiento y buscador (`<kbd>Ctrl+K</kbd>`) a la derecha.
    - **Fila Secundaria:** `SpringSegmentedControl` de estado indivisible (`Todos`, `En Curso`, `Pendientes`, `Completados`), selector de géneros con búsqueda, selector de fechas y botón de reseteo.
    - Breakpoints alineados a `lg:flex-row` para evitar saltos asimétricos entre tablet y escritorio.
- **Ilustración Contextual de Estados Vacíos (`BentoCatalogGrid.tsx`):**
  - Muestra icono `Film` para películas y `Gamepad2` para videojuegos cuando un filtro no arroja resultados.
- **Ergonomía de Layout Canvas Limpio (`page.tsx` & `ScrollToTop.tsx`):**
  - Reducido el padding inferior de `page.tsx` de `pb-28 sm:pb-32` a `pb-16` tras el retiro del dock flotante.
  - Reposicionado el botón flotante `ScrollToTop` a `bottom-8` en lugar de `bottom-24`.
- **Centralización de Versión:**
  - Elevada la versión a `2.6.1` en `package.json` y `@repo/web`, consumida globalmente a través de `apps/web/src/lib/version.ts` (`APP_VERSION`).

### Removed (Poda Masiva de >2,000 LoC de Slop y Código Obsoleto)
- **Scripts Auxiliares Legados de Orquestación (-1,280 LoC):**
  - Eliminados 5 scripts auxiliares legados de orquestación y verificación que quedaron fuera de uso.
- **Componente Huérfano Retirado (-152 LoC):**
  - Eliminado `apps/web/src/components/brand/FloatingIslandNavDock.tsx`.
- **Slop de Pruebas Estáticas (`apps/web/tests/web.test.ts`, ~650 LoC):**
  - Depuradas aserciones estáticas de lectura de strings CSS obsoletas de fases previas, preservando cobertura lógica, funcional y de contratos.
- **Estilos Huérfanos (`globals.css`):**
  - Purgadas las variables `--glow-crimson` y la clase `.glow-crimson`.

---

## [2.6.0] - 2026-11-01 (Refactorización UI/UX, Sincronización Notion y Ergonomía Visual)

### Added
- **Sincronización Notion ➔ App (`POST /api/sync/notion` & `TelemetryModal.tsx`):**
  - Endpoint dedicado para reconciliar y forzar la importación manual de videojuegos y películas desde Notion hacia SQLite local.
  - Tarjeta y botón `"Sincronizar Notion ahora"` en el modal de telemetría, simétrico a la acción de Steam.

### Changed & Refactored
- **Rediseño de Barra de Filtros y Corrección de Estados (`CatalogHeader.tsx`):**
  - Eliminado el clipping vertical que cortaba las píldoras de Estado (`En Curso / Jugando`, `Pendientes`, `Completados`) por `overflow-x-auto` ajustado.
  - Consolidada la barra de control en un diseño cohesivo de 2 niveles.
- **Corrección Quirúrgica de Barra de Búsqueda (`CatalogHeader.tsx`):**
  - Limpiado el placeholder para eliminar la duplicidad `(Ctrl+K o /)`, permitiendo que la insignia `<kbd>Ctrl+K</kbd>` flote en el extremo derecho sin solaparse sobre el texto.
- **Simetría y Balance de KPIs en Analíticas (`AnalyticsModal.tsx`):**
  - Cuadrícula de 4 tarjetas estandarizada con `min-h-[145px]`, etiquetas y cajas de iconos unificadas, números monoespaciados y footers alineados.
- **Eliminación de Redundancia en Ratio de Finalización (`ConsolidatedMetricBand.tsx`):**
  - Sustituida la columna duplicada de finalización por la métrica de Racha Activa de Juego (`streakDays` días consecutivos), reservando la barra de progreso segmentada interactiva para `SegmentedProgressCard`.
- **Evolución de Navegación y Retiro de Barra Flotante Inferior (`FloatingIslandNavDock.tsx`):**
  - Reubicado el acceso directo a Analíticas en el `BrandHeader` superior y retirado el dock flotante fijo inferior para despejar el área de catálogo.

---

## [2.5.1] - 2026-11-01 (Hotfix Proxy Fallback Rewrites, Dynamic App Version & Gateway Hardening)

### Fixed & Hardening
- **Resiliencia de Reverse Proxy en Next.js (`apps/web/next.config.mjs` & `apps/web/src/app/api/[...path]/route.ts`):**
  - Migrados los `rewrites` estáticos de `next.config.mjs` a la clave `fallback: [...]`, erradicando el error no capturado `ECONNREFUSED 127.0.0.1:3001` cuando el backend aún no ha levantado o está reiniciando.
  - El handler dinámico en runtime (`route.ts`) asume el control sobre `/api/[...path]`, normalizando segmentos de ruta, sanitizando payloads vacíos en POST/PUT sin forzar `duplex: "half"`, e inyectando `Cache-Control: no-store, no-cache, must-revalidate` en respuestas HTTP 502 JSON controladas.
- **Sincronización Dinámica de Versión en Frontend e Infraestructura (`apps/web/src/app/page.tsx`, `BrandHeader.tsx`, `docker-compose.yml`, `.env.example`):**
  - Eliminado el string hardcodeado `"v2.4.0"` en `page.tsx`, resolviendo `process.env.NEXT_PUBLIC_APP_VERSION || "v2.5.1"`.
  - Inyectada la variable `NEXT_PUBLIC_APP_VERSION` en el servicio `showcase-web` en `docker-compose.yml` y documentada en `.env.example`.
- **Cobertura de Tests Unitarios (`apps/web/tests/api-proxy.test.ts` & `apps/web/tests/web.test.ts`):**
  - Añadidas 3 pruebas unitarias para certificar la respuesta 502 con cabeceras `no-store`, el soporte de POST sin body y la resolución de `NEXT_PUBLIC_APP_VERSION`.

---

## [2.5.0] - 2026-11-01 (Poda Masiva, Hero Contextual, Analítica Cinefilia, Batch AI, Snapshot Backup y Resiliencia Gateway)

### Added & Modularized
- **Hero Contextual Inteligente (`apps/web/src/components/catalog/AiRecommendationHero.tsx` & `apps/web/src/app/page.tsx`):**
  - Soporte polimórfico adaptativo según filtro activo (`ALL`, `GAMES`, `MOVIES`).
  - Despliegue dinámico de `"Selección Cinematográfica IA"` para películas y `"Recomendación Contextual IA"` para videojuegos o catálogo completo.
  - Interacción a nivel de tarjeta (`role="button"`, `tabIndex={0}`, `cursor-pointer`, `onKeyDown` accesible) hacia `ItemDetailModal`.
- **Analítica Unificada con Métricas de Cinefilia (`packages/server/src/controllers/analytics.controller.ts` & `apps/web/src/components/analytics/AnalyticsModal.tsx`):**
  - Métricas de cine en `/api/analytics`: `totalMovies`, `estimatedWatchTimeHours` y `movieCompletionRate`.
  - Agregador unificado de géneros consolidando videojuegos y películas en ranking con badges Crimson y Slate.
- **Enriquecimiento Masivo IA en Lote (`packages/server/src/controllers/enrich.controller.ts` & `apps/web/src/components/settings/TelemetryModal.tsx`):**
  - Nuevo endpoint `POST /api/enrich/batch` con filtrado por tipo (`ALL`, `GAME`, `MOVIE`), balanceo distributivo y concurrencia controlada para proteger cuotas de Gemini.
  - Botón `"Enriquecimiento Masivo en Lote"` en `TelemetryModal.tsx` con estado reactivo, spinners y confirmación visual.
- **Snapshot y Respaldo en un Clic (`packages/server/src/controllers/backup.controller.ts` & `apps/web/src/components/settings/TelemetryModal.tsx`):**
  - Nuevo endpoint `GET /api/backup/export` con exportación completa de SQLite a JSON estructurado (`notion-entertainment-backup.json`) y credenciales enmascaradas.
  - Enlace directo de descarga en `TelemetryModal.tsx`.

### Fixed & Architecture Hardening
- **Resiliencia de Gateway Proxy en Next.js (`apps/web/next.config.mjs` y `apps/web/src/app/api/[...path]/route.ts`):**
  - Resuelta la colisión entre `rewrites()` estáticos y el catch-all reverse proxy en runtime (`route.ts`) mediante `fallback: [...]` para SSE (`/api/events`), streaming y errores HTTP 502 JSON controlados.
  - Alineado el fallback de `INTERNAL_API_URL` a `http://127.0.0.1:3001`.
- **Sincronización Uniforme de Versión en Frontend (`apps/web/src/app/page.tsx` y `BrandHeader.tsx`):**
  - Conectado `BrandHeader` a `process.env.NEXT_PUBLIC_APP_VERSION`.

### Removed & Optimized (Anti-Slop)
- **Poda Masiva de 1,160 Líneas de Código:**
  - Simplificados `CustomSelect.tsx` (-140 LoC) y `MorphButton.tsx` (-169 LoC).
  - Optimizado `SpotlightCard.tsx` con variables CSS nativas (`--mouse-x`, `--mouse-y`).
  - Creado `notion-props.helper.ts` (+297 LoC) unificando la extracción segura de propiedades Notion y reduciendo `notion-sync.service.ts` (-387 LoC).

### Quality Gate & DevOps
- **Pipeline de Release Estricto en Tags (`.github/workflows/release.yml`):**
  - Limitada la publicación automática de contenedores GHCR y corte de GitHub Releases a tags semánticos `v*` y `workflow_dispatch`.
- **Certificación de Pruebas:**
  - 256 pruebas unitarias y de integración aprobadas (`bun test`) junto con validación de contratos y artefactos.

---

## [2.4.0] - 2026-11-01 (Resiliencia Daemon, Fecha Película Notion, Atajos Web y Drawer Analíticas)

### Added & Enhanced
- **Atajos de Teclado Globales (`apps/web/src/lib/useKeyboardShortcuts.ts`):**
  - Listener accesible para `/` o `Ctrl+K` (foco en búsqueda), `Escape` (cierre de modales) y `T` (alternancia de tema), ignorando inputs y textareas editables.
- **Fecha de Visualización de Películas (`MovieCard.tsx` & `ItemDetailModal.tsx`):**
  - Extracción de fecha de compleción desde Notion (`completionDate`), formateador defensivo `formatDate` y badge con icono `CalendarCheck`.
- **Drawer Visual de Analíticas (`AnalyticsModal.tsx`):**
  - Modal accesible con distribución de géneros, ratio de finalización y soporte responsive `<640px`.

### Fixed & Hardening
- **Timeouts Defensivos en Clientes HTTP Daemon:**
  - Añadido `AbortSignal.timeout(8000)` en `steam.client.ts`, `tmdb.client.ts` y `hltb.client.ts`.
- **Coalescencia Anti-Split-Brain en Sincronización:**
  - Matching robusto de videojuegos por `cleanTitle` para evitar registros duplicados en SQLite.

---

## [2.3.0] - 2026-10-31 (Ordenamiento Multicriterio, Filtro Dinámico de Géneros y Prompt Anti-Slop)

### Added & Enhanced
- **Ordenamiento Multicriterio (`CatalogHeader.tsx` & `BentoCatalogGrid.tsx`):**
  - Opciones: `"Jugados recientemente"`, `"Más jugados"`, `"Mejor calificados"` y `"Alfabético (A-Z)"`.
- **Filtro Dinámico de Géneros:**
  - Extracción en caliente de géneros activos en la biblioteca y barra de filtrado por píldoras con botón de limpieza.
- **Prompt Anti-Slop para Gemini:**
  - Reducción de temperatura a `0.35` y directivas negativas para evitar clichés narrativos en análisis de Vibe.

---

## [2.2.2] - 2026-10-31 (Microinteracciones en Modales, Feedback de Búsqueda y Animaciones)

### Added & Enhanced
- **Microinteracciones en UI:**
  - Rotación en botones de cierre, elevación de enlaces externos y rotación de re-análisis IA en `ItemDetailModal.tsx`.
  - Micro-desplazamiento de flechas en `AiRecommendationHero.tsx` y botón de limpieza de búsqueda cuando no hay resultados.

---

## [2.2.1] - 2026-10-31 (Skeleton Shimmer, Hover Lift y Feedback Reactivo)

### Added & Enhanced
- **Loading States con Shimmer (`BentoCatalogGrid.tsx`):**
  - Reemplazo de spinners planos por skeletons animados conectados a TanStack Query.
- **Feedback Reactivo de Tarjetas:**
  - Efectos de hover lift (`hover:-translate-y-1.5`), borde luminoso carmesí (`hover:border-rose-500/40`) y escala de imagen (`group-hover:scale-106`).

---

## [2.2.0] - 2026-10-31 (Enriquecimiento Notion, Calificación 1-5, Fechas de Culminación y Pulido UI)

### Added & Enhanced
- **Soporte de Calificaciones y Fechas en Esquema SQLite:**
  - Campos `rating`, `completionDate` y `summary` en modelos `Game` y `Movie`.
  - Extractores resilientes para estrellas y fracciones en `notion-sync.service.ts`.
  - Rediseño de `ItemDetailModal.tsx` con despliegue de estrellas 1-5 y resumen personal.

---

## [2.0.1] - 2026-10-31 (Estabilización Producción: Concurrencia SQLite, Proxy Runtime, Dark/Light Mode y Telemetría Soberana)

### Fixed & Architecture Hardening
- **Eliminación de Condición de Carrera en Repositorio de Ajustes SQLite (`ai-settings.repository.ts`):**
  - Sustituida la secuencia `findUnique` + `create` por `prisma.aiSettings.upsert({ where: { id: "default" } })`, erradicando `Unique constraint failed on the fields: (id)`.
  - Sincronización soberana con `process.env.GEMINI_MODEL`.
- **Robustecimiento del Proxy en Runtime de Next.js (`apps/web/src/app/api/[...path]/route.ts`):**
  - Bufferización con `await upstreamRes.arrayBuffer()` para peticiones no-SSE, erradicando `UND_ERR_SOCKET` y `failed to pipe response`.
  - Vinculación de `request.signal` para cancelación limpia de streams y manejo de desconexión con HTTP 499.
- **Reconstrucción del Sistema de Diseño Dual (Dark / Light Mode):**
  - Añadida directiva `@custom-variant dark (&:where(.dark, .dark *));` en `apps/web/src/app/globals.css`.
  - Erradicadas clases oscuras fijas (`bg-[#111113]`) en `DarkIslandSplineCard`, `SegmentedProgressCard`, `SpotlightCard`, `BentoCatalogGrid`, `GameCard`, `MovieCard` e `ItemDetailModal`.
- **Copia de Assets Estáticos en Imagen Docker (`apps/web/Dockerfile`):**
  - Añadida capa `COPY --from=builder /app/apps/web/public ./public` en etapa `runner`, resolviendo el 404 del logotipo en el header.
- **Purificación del Modal de Telemetría (Showcase Público de Solo Lectura):**
  - Eliminado `AiModelConfigForm.tsx` (inputs de API Keys, selectores de modelos y sliders de temperatura).
  - Diseñada tarjeta informativa de solo lectura con modelo activo, proveedor, selector de apariencia y botón `"Sincronizar Steam hacia Notion"` con `MorphButton`.
- **Integración de `SpringSegmentedControl` en Gráfica de Series de Tiempo:**
  - Sustituidos botones planos por píldora animada con física de resortes para rangos 7D / 30D / 90D en `DarkIslandSplineCard.tsx`.
- **Sincronización Bootstrap en `DaemonScheduler`:**
  - Disparo inicial diferido a los 3 segundos de iniciar el servidor para hidratar SQLite desde Notion sin esperar el ciclo de 120 segundos.

---

## [2.0.0] - 2026-10-28 (Migración Radical Docker, Stack TypeScript, Hono RPC & Next.js)

### Added & Architecture Overhaul
- **Monorepo Modular con Bun Workspaces (`packages/*`, `apps/*`):**
  - `@repo/database`: Persistencia local-first con Prisma ORM sobre SQLite embebido (`./data/entertainment.db`) y pragmas WAL (`PRAGMA journal_mode = WAL;`, `busy_timeout = 5000;`).
  - `@repo/server`: Daemon backend en Hono y Bun exponiendo `AppType` RPC para `/api/games`, `/api/movies`, `/api/live/status`, `/api/analytics`, `/api/settings/ai` y `/healthz`.
  - `@repo/web`: Showcase interactivo en Next.js (App Router) con Bento Grid, tarjetas holográficas, dock flotante magnético y soporte de tema oscuro y claro.
- **Pipeline de Enriquecimiento Contextual con Gemini:**
  - Servicio `@google/genai` con salidas JSON estructuradas (`vibeTags`, `personalizedPitch`, `thematicTropes`, `completionEstimateWeeks`).
  - Caché relacional `ai_enrichments` con `findManyByTargets` anti-N+1.
- **Workers Autónomos en Segundo Plano:**
  - Sondeo incremental de Notion por `last_edited_time` preservando candados manuales.
  - Monitor de Steam cada 60s con detección de sesión activa y debounce de gracia de 3 minutos.

### Contenerización & DevOps
- `docker-compose.yml`: Archivo único para despliegue con imágenes GHCR (`notion-entertainment-daemon-api` y `notion-entertainment-showcase-web`), puertos 3000/3001, volumen `./data:/app/data` y healthchecks.
- `packages/server/Dockerfile`: Imagen Alpine con Bun, OpenSSL y SQLite musl, volumen `/app/data` y healthcheck `/healthz`.
- `apps/web/Dockerfile`: Imagen Next.js en modo `standalone` con usuario sin privilegios `nextjs:nodejs` (UID 1001).
- `.github/workflows/docker-build.yml`: Construcción y publicación en GHCR (`linux/amd64`).
- `.env.example`: Plantilla documentada de variables de entorno.

### Quality Gate & Verification
- Nivel 1 (Unitarios): `142` pruebas aprobadas (`100% pass`, `< 500ms` por suite).
- Nivel 2 (Smoke Tests): Endpoints Hono RPC y compilación Next.js (`web:build`) validados.
- Nivel 3 (ODD & DOM): Presupuesto DOM `< 800` nodos (`450-520` reales) y cero errores de consola. Veredicto vinculante `PASS` sellado para el corte `v2.0.0`.

---

## Histórico Previo

- [Changelog Histórico v1](./CHANGELOG_v1.md) — Corte inicial `v1.0.0` (2026-10-25).
