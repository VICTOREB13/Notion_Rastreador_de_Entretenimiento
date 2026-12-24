---
title: Arquitectura del Sistema
tipo: arquitectura
stack_pack: stack-enterprise
estado: activo
fecha: 2026-12-24
tags: [proyecto, arquitectura, entretenimiento, monolito-modular, vsa, bun, hono, sqlite, nextjs]
---

# Arquitectura del Sistema: Notion Rastreador de Entretenimiento

> **Living Doc (SSoT Técnica):** Fotografía vigente de la arquitectura, topología modular, contratos de integración y decisiones de arquitectura (ADRs).

## Topología

### Stack Oficial

- **Stack Pack Activo:** `stack-enterprise`
- **Lenguaje y Runtime:** TypeScript sobre **Bun** (ejecución de servidor, gestión de workspace y suite de pruebas nativa).
- **API y RPC:** **Hono** con validación **Zod** y exportación de `AppType` para RPC tipado de extremo a extremo.
- **Persistencia Local-First:** **SQLite** embebido (`file:./data/entertainment.db`) administrado por **Prisma ORM** en modo WAL (`PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 15000`).
- **Frontend Showcase Web:** **Next.js** (App Router), **React**, **Tailwind CSS**, **TanStack Query**, **Motion** y **Lucide React**. Incluye un reverse proxy dinámico catch-all (`apps/web/src/app/api/[...path]/route.ts`) para streaming Server-Sent Events (SSE) y respuestas resilientes 502/503 con rewrites en modo `fallback`.
- **Integraciones Externas:** **Notion REST API** (Headless CMS y SSoT), **Steam Web API** y Store API, **RAWG API**, **TMDB API**, **Wikipedia OpenSearch API**, **HowLongToBeat** y **Google Gemini** (`@google/genai`).
- **Despliegue y Contenedores:** **Docker Compose** y **Dokploy** con imágenes precompiladas en **GHCR**, volumen persistente `./data:/app/data` y publicación automática en tags `v*`.

### Diagrama de Contenedores e Integraciones

```mermaid
flowchart LR
    subgraph EXT["Proveedores Externos"]
        STEAM["Steam Web API & Store"]
        NOTION["Notion Headless CMS (SSoT)"]
        TMDB["TMDB & Wikipedia"]
        HLTB["HowLongToBeat"]
        AI["IA (Gemini activo; Groq/DeepSeek/Ollama propuestos)"]
    end

    subgraph MONO["Monolito Modular (Bun Workspace)"]
        subgraph WEB["apps/web (Next.js Showcase)"]
            UI["Bento UI & Filtros 2 Niveles"]
            PROXY["Reverse Proxy Catch-All & SSE"]
        end

        subgraph SRV["packages/server (Daemon API)"]
            HONO["Controladores Hono RPC (/api/*)"]
            SCHED["DaemonScheduler & Sync Services"]
            SSE["Stream SSE (/api/events)"]
        end

        subgraph DB["packages/database (Local-First)"]
            PRISMA["Repositorios Prisma ORM"]
            SQLITE[("SQLite WAL (entertainment.db)")]
        end
    end

    STEAM --> SCHED
    NOTION <-->|"Sync Bidireccional (Delta + Push)"| SCHED
    TMDB --> SCHED
    HLTB --> SCHED
    AI <--> SCHED

    SCHED --> PRISMA
    HONO --> PRISMA
    PRISMA --> SQLITE

    SCHED --> SSE
    UI <--> PROXY
    PROXY <-->|"Hono RPC / HTTP"| HONO
    SSE -->|"EventStream"| PROXY
```

### Jerarquía Modular

```text
MODULAR MONOLITH (Nivel Macro: Monorepo y Despliegue Unificado)
├── packages/database/       [Esquema Prisma, cliente SQLite WAL y repositorios]
├── packages/server/         [Daemon HTTP, schedulers, clientes externos y servicios]
│   └── src/controllers/     [Nivel Meso: Slices por dominio]
│       ├── games / movies / analytics / enrich
│       └── sync / settings / live / events / backup
└── apps/web/                [Showcase Web Next.js]
    ├── src/app/api/[...path]/route.ts  [Reverse proxy dinámico + SSE]
    └── src/components/      [Nivel Micro: Componentes < 300 LoC]
        ├── brand / catalog / detail / analytics
        └── layout / live / settings / ui
```

- **Nivel Macro (Monolito Modular):** Tres paquetes cohesivos (`@repo/database`, `@repo/server`, `@repo/web`) sin sobrecoste de red ni microservicios innecesarios.
- **Nivel Meso (Slices por Dominio):** Casos de uso encapsulados por dominio con contratos documentados en [Especificación de API](./api_spec.md) y pruebas automatizadas por paquete/dominio.
- **Nivel Micro (Componentes y Controladores):** Separación estricta entre controladores HTTP (`*.controller.ts`), validadores Zod, servicios puros (`*.service.ts`), repositorios y componentes React atómicos.
- **Presupuesto de Líneas de Código:** Máximo **300 LoC** en componentes y slices de dominio; máximo **500 LoC** en general.

---

## Fronteras y ADRs

### Puertos, Adaptadores e Invariantes de Dominio

#### Invariantes Rectores

- **Inversión de Dependencias (DIP):** Los servicios de aplicación dependen de interfaces abstractas de integración y repositorio, desacoplando la lógica de negocio del proveedor HTTP o SDK concreto.
- **Local-First & Offline Resilience:** La persistencia primaria reside en SQLite embebido (`entertainment.db`); la interfaz continúa operando aun ante caídas temporales de Notion, Steam o TMDB.
- **Zero-Overwrite (Protección de Candados):** Las propiedades curadas manualmente por el usuario o en estados terminales (`Jugado`, `Vista`) están protegidas contra sobreescrituras de procesos automáticos.
- **Fuzzy Deduplication & Anti-Split-Brain:** Normalización con `cleanGameTitle(title)` (idempotente: elimina marcas registradas, sufijos de plataforma y puntuación redundante) y similitud `computeSimilarityRatio(a, b)` (coeficiente Dice/Levenshtein, umbral `>= 0.85`) para reconciliar títulos entre Steam, TMDB y Notion sin duplicarlos.
- **Exclusividad Local de IA:** Las propiedades inferidas por IA (`vibeTags`, `personalizedPitch`, `thematicTropes`, `completionEstimateWeeks`) se almacenan exclusivamente en `ai_enrichments` en SQLite; Notion jamás recibe columnas de IA.

#### Puertos de Integración Externa (Driven Ports)

| Puerto | Contrato Principal | Propósito |
| :--- | :--- | :--- |
| `INotionSyncClient` | `fetchModifiedPages`, `fetchAllPages`, `createPage`, `updatePageProperties`, `queryDatabase` | Lectura delta por `last_edited_time` y mutaciones atómicas sobre Notion REST API. |
| `ISteamClient` | `getOwnedGames`, `getPlayerSummary`, `getAppDetails` | Biblioteca de juegos, actividad en vivo (`gameid`, `gameextrainfo`), portadas y géneros. |
| `ITmdbClient` | `searchMovie`, `getMovieDetails` | Búsqueda de metadatos, pósters y sinopsis cinematográficas en español. |
| `IWikipediaClient` | `searchArticleUrl` | Localización de enlaces canónicos en Wikipedia OpenSearch. |
| `IHltbClient` | `searchDuration` | Estimaciones de duración principal (`hltbMain`) y completista (`hltbCompletionist`). |
| `IAiProvider` | `generateEnrichment`, `testConnection` | Contrato polimórfico de inferencia IA (`AiPromptPayload` -> `AiEnrichmentResult`). Implementación activa: `IGeminiEnricher` / `GeminiClient` con salida JSON estructurada. |

#### Puertos de Repositorio (SQLite / Prisma)

| Repositorio | Operaciones Clave |
| :--- | :--- |
| `IGameRepository` | `findById`, `findByNotionPageId`, `findBySteamAppId`, `findByCleanTitle`, `upsert`, `list`, `updatePlaytime`, `updateStatus` |
| `IMovieRepository` | `findById`, `findByNotionPageId`, `findByTmdbId`, `upsert`, `list`, `updateStatus` |
| `ISessionRepository` | `findActiveSession`, `startSession`, `closeSession`, `getRecentSessions` |
| `IDailyPlaytimeRepository` | `recordPlaytime`, `getTimeSeries` |
| `IAiSettingsRepository` | `getSettings`, `updateSettings` (con `upsert` atómico sobre `id: "default"`) |
| `IAiEnrichmentRepository` | `findByTarget`, `findManyByTargets` (batch anti-N+1), `getParsedEnrichment`, `upsert` |

#### Servicios Núcleo y Costuras de Flujo de Datos

- **`NotionSyncService`:** Ejecuta el sondeo incremental (`last_edited_time`) y la reconciliación completa (`forceFullSync`) actualizando SQLite sin alterar candados manuales.
- **`SteamLiveService` & `PlaytimeTrackerService`:** Monitorean `GetPlayerSummaries` cada 60 segundos con debounce de gracia de 3 minutos; abren/cierran `game_sessions`, acumulan `daily_playtime`, promueven `"Por Jugar" -> "Jugando"` y disparan push inmediato hacia Notion.
- **`SteamToNotionSyncService`:** Reconcilia horas acumuladas y estados locales/Steam hacia Notion, incluyendo registros `steam-auto-*`.
- **`DaemonScheduler`:** Coordina la sincronización bootstrap diferida al arrancar y los ciclos periódicos bidireccionales.

Flujos principales:
1. **Ingesta Notion -> Local:** `Notion REST API` -> `INotionSyncClient` -> `NotionSyncService` -> `IGameRepository`/`IMovieRepository` -> `SQLite` -> evento SSE `catalog_updated`.
2. **Monitor en Vivo Steam -> Local & Notion:** `Steam Web API` -> `ISteamClient` -> `SteamLiveService` -> `ISessionRepository` + `IDailyPlaytimeRepository` -> `SteamToNotionSyncService` -> `/api/live/status`.
3. **Pipeline de Enriquecimiento IA:** `Game`/`Movie` -> `geminiEnricherService` -> `IAiProvider` -> `IAiEnrichmentRepository` (caché SQLite) -> Showcase Web.

---

### ADR-001: Sincronización Bidireccional con Notion como SSoT

- **Estado:** Aceptado e implementado.
- **Contexto:** Los cambios locales de tiempo jugado y estado (`"Jugando"`) sobrescribían `lastSyncAt`, provocando que el guardia anti-loop descartara ediciones reales hechas en Notion. Además, Notion trunca `last_edited_time` a precisión de minuto (`:00.000Z`), omitiendo ediciones dentro del mismo minuto.
- **Decisión:**
  - `gameRepository.updatePlaytime()` y `updateStatus()` no contaminan `lastSyncAt` en escrituras puramente locales; `lastSyncAt` solo se actualiza con `page.lastEditedTime` al reconciliar con Notion.
  - `NotionSyncService` aplica un **lookback de 2 minutos (`120_000 ms`)** sobre `last_edited_time` y comparación estructural (`hasGameNotionDiff` / `hasMovieNotionDiff`) para detectar cambios dentro del mismo minuto.
  - Serialización/mutex entre `syncGameToNotion(gameId)` (push inmediato al abrir/cerrar sesión Steam) y `syncSteamToNotion()` (push periódico o manual), usando fusión `Math.max` de horas locales y reconciliación de páginas `steam-auto-*`.
  - `DaemonScheduler.runBidirectionalSyncCycle()` ejecuta Pull desde Notion seguido de Push desde Steam/SQLite; `POST /api/sync/notion` usa `forceFullSync: true` por defecto salvo que el caller envíe `false`.
  - El botón **`Sync Notion`** en el header ejecuta explícitamente el flujo **Pull (Notion SSoT) -> Push (Web/Steam)**.

### ADR-002: Resiliencia Docker y SQLite para Discos Lentos

- **Estado:** Aceptado e implementado.
- **Contexto:** En hosts con HDD o inicialización lenta del volumen `./data`, el contenedor del servidor fallaba antes de que `prisma db push` o los locks de SQLite se liberaran, generando errores de arranque y `ECONNREFUSED` en el proxy web.
- **Decisión:**
  - Configurar `PRAGMA journal_mode = WAL` y `PRAGMA busy_timeout = 15000` en el cliente SQLite.
  - Implementar `waitForDatabase()` con backoff exponencial (`2s..15s`) y validación de esquema (`requireSchema` con verificación de tabla `games`).
  - Levantar el servidor HTTP inmediatamente manteniendo la compuerta `databaseReady = false`: `GET /healthz` y `/api/*` devuelven `503` con `status: "waiting_for_db"` hasta que la base esté operativa, evitando abortar el proceso.
  - Configurar `docker-entrypoint.sh` con hasta 20 reintentos de `prisma db push` y ampliar en `docker-compose.yml` el healthcheck (`start_period: 120s`, `retries: 12`).
  - Reintentar en el reverse proxy de Next.js las peticiones idempotentes (`GET`/`HEAD`) ante respuestas transitorias `ECONNREFUSED`/`502`/`503`.

### ADR-003: Plataforma Web Moderna y Presupuesto DOM

- **Estado:** Aceptado e implementado.
- **Contexto:** Las abstracciones manuales de modales (`modalStack`, bloqueo de `document.body.style.overflow`), listeners continuos de scroll y menús desplegables fuera de Top Layer degradaban accesibilidad, fluidez y mantenibilidad.
- **Decisión:**
  - Adoptar **`<dialog>` nativo** en Top Layer (`showModal()`, `useId()`, `closedby`, `overscroll-behavior: contain`, `@starting-style` + `allow-discrete`) unificando `DialogModal` e `ItemDetailModal`.
  - Promover los menús de `CustomSelect` a **`popover="auto"`** con **CSS Anchor Positioning** (`anchorName`, `positionAnchor`, `position-area: block-end span-inline-end`) y respaldo `@supports`.
  - Sincronizar el tema dual mediante **`color-scheme: light dark`**, exportación `Viewport`, **View Transitions** circulares (`--vt-x`, `--vt-y`, `--vt-r`) retirando `.vt-active` en `transition.finished`, y scrollbars W3C (`scrollbar-color`, `scrollbar-width: thin`).
  - Usar raíz semántica **`<article>`** con botón estirado `.card-action::after` + `:has(.card-action)`, landmark **`<search>`**, centinela **`IntersectionObserver`** en `ScrollToTop`, capa GPU `body::before`, `toSorted()` y `decoding="async"`.
  - Mantener el presupuesto DOM en **`< 800` nodos óptimo** y **`< 1400` nodos fatal** (referencia medida: **443 nodos** en shell estático; **1,006 nodos** con 12 tarjetas + Hero).

### ADR-004: Arquitectura Multi-Proveedor de IA Soberana

- **Estado:** Propuesto (roadmap futuro; actualmente **Google Gemini** permanece como proveedor único activo por defecto).
- **Contexto:** Aunque Google Gemini cubre el enriquecimiento en español con alta calidad, existen escenarios que requieren inferencia 100% offline/privada (**Ollama** local), ultra-baja latencia (**Groq**), optimización de costos (**DeepSeek**) y conmutación automática ante errores de cuota o red.
- **Decisión propuesta:**
  - Aprovechar el esquema ya preparado en Prisma (`AiSettings` con `activeProvider`, `geminiApiKey`, `deepseekApiKey`, `groqApiKey`, `ollamaBaseUrl`, `selectedModel`, `temperature`; y `AiEnrichment` con `provider`, `modelUsed`, `rawResponse`).
  - Introducir el patrón **Adapter & Factory** mediante la interfaz `IAiProviderClient` (`providerId`, `generateEnrichment`, `testConnection`) y `AiProviderFactory`, implementando adaptadores `GeminiClient`, `GroqClient`, `DeepSeekClient` y `OllamaClient`.
  - Mantener compatibilidad directa con los contratos existentes `GET /api/settings/ai`, `PUT /api/settings/ai` y `POST /api/settings/ai/test` (ver [AI y Configuración](./api/ai_settings.md)).
  - Estrategia de fallback automático: si el proveedor activo falla por timeout, `ECONNREFUSED` o HTTP `429`, conmutar al proveedor secundario (Gemini) antes de persistir el resultado en SQLite.

```mermaid
flowchart TD
    REQ["Solicitud de Enriquecimiento IA"] --> FACTORY["AiProviderFactory"]
    FACTORY --> ACTIVE["Proveedor Activo (Ollama / Groq / DeepSeek)"]
    ACTIVE -->|"Éxito"| DB[("Guardar en SQLite (ai_enrichments)")]
    ACTIVE -->|"Timeout / 429 / ECONNREFUSED"| FALLBACK["Fallback Secundario (Google Gemini)"]
    FALLBACK --> DB
```

- **Fases futuras de adopción:**
  1. Implementar adaptadores `GroqClient`, `DeepSeekClient` y `OllamaClient` bajo `IAiProviderClient` con prompts JSON deterministas.
  2. Conectar la selección dinámica y validación en caliente en `settings.controller.ts` (`PUT /api/settings/ai` y `POST /api/settings/ai/test`).
  3. Añadir selector de proveedor con test de latencia en `TelemetryModal.tsx`.
  4. Incorporar suite de pruebas unitarias con mocks HTTP para cada adaptador.

### ADR-005: Migración del Daemon a Go Puro y Excepción SQLite (`modernc.org/sqlite`)

- **Estado:** Aceptado (en implementación progresiva junto a la convivencia temporal de `packages/server`).
- **Contexto:** El runtime Bun + Prisma sobre HDD lentos arrastraba overhead de memoria, binario pesado y fricción de locks con el wrapper nativo de Prisma. El catálogo `stack-go` prioriza PostgreSQL por defecto, pero este proyecto es single-user local-first y ya opera sobre un archivo SQLite WAL persistido en volumen (`entertainment.db`).
- **Decisión:**
  - Implementar el nuevo daemon en `services/daemon/` bajo **`stack-go`** con **Go puro (`CGO_ENABLED=0`)**, `net/http` (`ServeMux` con patrones de verbo), `log/slog` estructurado en JSON y compilación estática `GOOS=linux GOARCH=amd64 -ldflags="-s -w"`.
  - **Excepción documentada de persistencia:** Mantener **SQLite** embebido mediante el driver pure-Go **`modernc.org/sqlite`** (cero CGO) para preservar compatibilidad directa con bases existentes y despliegues ligeros en volumen único.
  - Activar `sqlite.StrictPragmas(true)` al arranque, rechazar parámetros `_pragma` o `;` en `DATABASE_URL`, abrir el pool con `SetMaxOpenConns(1)` y aplicar el DSN validado `_busy_timeout=15000&_journal_mode=WAL&_synchronous=NORMAL&_foreign_keys=on&_txlock=immediate`.
  - Embeber migraciones idempotentes (`go:embed`) compatibles con el esquema Prisma actual e incorporar columnas seguras (`coverExpiryAt`, `coverLocalPath`, `pendingPush`) mediante `PRAGMA table_info` + `ALTER TABLE`.
  - Reemplazar SDKs pesados de IA por llamadas REST directas `net/http` con `responseMimeType: "application/json"`, manteniendo exclusividad local de los enriquecimientos en SQLite.
  - Añadir caché local de portadas en `COVERS_DIR` servida por `GET /api/media/notion/:entity/:id` con nombres basados en hash SHA-256 para evitar *path traversal*.
  - Levantar el servidor HTTP inmediatamente detrás de `ReadinessGate` (`503 waiting_for_db` en `/healthz` y `/api/*`) mientras `WaitForDatabase` reintenta con backoff exponencial hasta estar operativo.

---

## Documentos Relacionados

- [Especificación de API](./api_spec.md)
- [Sistema de Diseño](./design_system.md)
- [Visión General del Proyecto](../project_overview.md)
