---
title: Arquitectura del Sistema
tipo: arquitectura
stack_pack: stack-go
estado: activo
fecha: 2026-12-24
tags: [proyecto, arquitectura, entretenimiento, monolito-modular, vsa, go, sqlite, nextjs]
---

# Arquitectura del Sistema: Notion Rastreador de Entretenimiento

> **Living Doc (SSoT Técnica):** Fotografía vigente de la arquitectura, topología modular, contratos de integración y decisiones de arquitectura (ADRs).

## Topología

### Stack Oficial

- **Stack Pack Activo:** `stack-go` (backend daemon en Go puro) acompañado de `apps/web` como vitrina web standalone (`stack-enterprise`).
- **Daemon API (`services/daemon`):** **Go puro (`CGO_ENABLED=0`)** con `net/http` (`ServeMux` con patrones de verbo), logs estructurados JSON (`log/slog`), compilación estática (`-trimpath -ldflags="-s -w"`), sonda nativa `-healthcheck` y *checkpoint* WAL en cierre ordenado.
- **Persistencia Local-First:** **SQLite** embebido (`file:/app/data/entertainment.db` en Docker) operado mediante **`modernc.org/sqlite`** (cero CGO), pragmas estrictos en modo WAL (`busy_timeout=15000`, `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=on`, `txlock=immediate`), `SetMaxOpenConns(1)` y migraciones SQL embebidas (`go:embed`).
- **Vitrina Web (`apps/web`):** **Next.js** (App Router, `output: "standalone"`), **React**, **Tailwind CSS**, **TanStack Query**, **Lucide React** y tipografía variable **Allo Friendly** (`AlloVariableFriendly.woff2`). Incluye un reverse proxy dinámico catch-all (`apps/web/src/app/api/[...path]/route.ts`) para streaming Server-Sent Events (SSE), reintentos idempotentes y respuestas resilientes 502/503 (sin `rewrites` estáticos en `next.config.mjs`).
- **Integraciones Externas:** **Notion REST API** (Headless CMS y SSoT), **Steam Web API** y Store API, **RAWG API**, **TMDB API**, **Wikipedia OpenSearch API**, **HowLongToBeat** y **Google Gemini** vía REST (`net/http`).
- **Despliegue y CI/CD:** **Docker Compose** y **Dokploy** con imagen `FROM scratch` para el daemon y **Bun** Alpine standalone no-root para la vitrina (cero Node en contenedores), contextos mínimos `.dockerignore`, workflows paralelos (`go-daemon` + `web-harness` en CI; `go_quality` / `web_quality` -> `build_daemon` / `build_web` -> `github_release` en release) con caché de Go, Bun, Next.js y Buildx en GHCR.

### Diagrama de Contenedores e Integraciones

```mermaid
flowchart LR
    subgraph EXT["Proveedores Externos"]
        STEAM["Steam Web API & Store"]
        NOTION["Notion Headless CMS (SSoT)"]
        TMDB["TMDB & Wikipedia"]
        HLTB["HowLongToBeat"]
        AI["IA (Gemini REST; Groq/DeepSeek/Ollama propuestos)"]
    end

    subgraph MONO["Monolito Modular (Go Daemon + Web Standalone)"]
        subgraph WEB["apps/web (Next.js Standalone / Bun Alpine)"]
            UI["Vitrina Allo Friendly & Filtros 2 Niveles"]
            PROXY["Reverse Proxy Catch-All & SSE"]
        end

        subgraph SRV["services/daemon (Go Puro / scratch)"]
            HTTP["Handlers net/http (/api/*, /healthz)"]
            COORD["SyncCoordinator & Scheduler"]
            SSE["Hub SSE (/api/events)"]
            MEDIA["CoverCache (COVERS_DIR)"]
            REPO["Adapters SQLite (modernc.org/sqlite)"]
            SQLITE[("SQLite WAL (entertainment.db)")]
        end
    end

    STEAM --> COORD
    NOTION <-->|"Sync Notion-First (Lookback + Push)"| COORD
    TMDB --> COORD
    HLTB --> COORD
    AI <--> COORD

    COORD --> REPO
    COORD --> MEDIA
    HTTP --> REPO
    HTTP --> MEDIA
    REPO --> SQLITE

    COORD --> SSE
    UI <--> PROXY
    PROXY <-->|"HTTP / JSON"| HTTP
    SSE -->|"EventStream"| PROXY
```

### Jerarquía Modular

```text
MODULAR MONOLITH (Nivel Macro: Despliegue Unificado con 2 Contenedores)
├── services/daemon/                  [Daemon HTTP Go puro (CGO_ENABLED=0)]
│   ├── cmd/daemon/                   [main.go (-healthcheck, WAL checkpoint), main_test.go]
│   ├── Dockerfile                    [Multi-stage golang-alpine -> scratch]
│   └── internal/
│       ├── config/                   [Carga y sanitización de entorno]
│       ├── domain/                   [Entidades, DTOs, normalizer, media Notion]
│       ├── ports/                    [Interfaces de repositorios, clientes y eventos]
│       ├── platform/                 [httpx (ReadinessGate, CORS, Logger) y scheduler]
│       ├── adapters/                 [sqlite, notion, steam, metadata, ai, media]
│       └── features/                 [Nivel Meso: Vertical Slices VSA]
│           ├── games / movies / analytics / backup
│           └── enrich / events / live / media / settings / sync
└── apps/web/                         [Vitrina Web Next.js Standalone]
    ├── Dockerfile                    [Multi-stage bun-alpine -> bun-alpine no-root]
    ├── src/app/api/[...path]/route.ts [Reverse proxy dinámico + SSE]
    ├── src/app/fonts/                [AlloVariableFriendly.woff2 + OFL.txt]
    ├── src/lib/                      [api.ts fetch nativo tipado, types.ts, hooks.ts]
    └── src/components/               [Nivel Micro: Componentes < 300 LoC]
        ├── brand / catalog / detail / analytics
        └── layout / live / settings / ui
```

- **Nivel Macro (Monolito Modular):** Dos unidades cohesivas (`services/daemon` y `apps/web`) coordinadas vía `docker-compose.yml` sin microservicios superfluos ni acoplamiento de paquetes TypeScript del backend.
- **Nivel Meso (Slices VSA):** Casos de uso encapsulados por dominio con contratos documentados en [Especificación de API](./api_spec.md) y suites co-localizadas (`*_test.go` y `apps/web/tests/`).
- **Nivel Micro (Hexagonal + Componentes):** Separación estricta entre handlers HTTP (`handler.go`), esquemas de validación (`schema.go`), servicios puros, puertos (`internal/ports`), adaptadores (`internal/adapters`) y componentes React atómicos.
- **Presupuesto de Líneas de Código:** Máximo **300 LoC** en componentes y slices de dominio; máximo **500 LoC** en general.

---

## Fronteras y ADRs

### Puertos, Adaptadores e Invariantes de Dominio

#### Invariantes Rectores

- **Inversión de Dependencias (DIP):** Los slices de `internal/features` dependen únicamente de interfaces definidas en `internal/ports`, aislando el dominio de SQLite, Notion, Steam, TMDB, RAWG, HLTB, Wikipedia y Gemini.
- **Local-First & Offline Resilience:** La persistencia primaria reside en SQLite embebido (`entertainment.db`) con caché local de portadas en `COVERS_DIR`; la vitrina continúa operando aun ante caídas temporales de servicios externos.
- **Notion como SSoT & Exclusión de Pendientes:** `SyncCoordinator` serializa pull/push con un semáforo cancelable por contexto; las filas con `pendingPush = 1` jamás se sobrescriben antes de confirmar su push hacia Notion.
- **Fuzzy Deduplication & Anti-Split-Brain:** Normalización con `CleanGameTitle` (idempotente) y similitud de títulos para reconciliar registros entre Steam, TMDB y Notion sin duplicarlos.
- **Exclusividad Local de IA:** Las propiedades inferidas por IA (`vibeTags`, `personalizedPitch`, `thematicTropes`, `completionEstimateWeeks`) se almacenan exclusivamente en `ai_enrichments` en SQLite; Notion jamás recibe columnas de IA.

#### Puertos de Integración Externa (`internal/ports/external.go`)

| Puerto | Contrato Principal | Propósito |
| :--- | :--- | :--- |
| `NotionClient` | `FetchModifiedPages`, `FetchAllPages`, `FetchPageBlocks`, `CreatePage`, `UpdatePage` | Lectura delta por `last_edited_time`, extracción de bloques de reseñas y mutaciones sobre Notion REST API. |
| `SteamClient` | `GetOwnedGames`, `GetPlayerSummary`, `GetAppDetails` | Biblioteca de juegos, actividad en vivo (`gameid`, `gameextrainfo`), portadas y géneros. |
| `TmdbClient` | `SearchMovie`, `GetMovieDetails` | Búsqueda de metadatos, pósters y sinopsis cinematográficas en español. |
| `RawgClient` | `SearchGame` | Metadatos complementarios de videojuegos. |
| `WikipediaClient` | `SearchArticleURL` | Localización de enlaces canónicos en Wikipedia OpenSearch. |
| `HltbClient` | `SearchDuration` | Estimaciones de duración principal (`hltbMain`) y completista (`hltbCompletionist`). |
| `GeminiClient` | `GenerateEnrichment`, `TestConnection` | Inferencia REST estructurada en JSON (`responseMimeType: "application/json"`). |
| `CoverCache` | `EnsureLocal`, `Resolve` | Descarga segura con nombres SHA-256 en `COVERS_DIR` y detección de expiración S3. |

#### Puertos de Repositorio (`internal/ports/repositories.go`)

| Repositorio | Operaciones Clave |
| :--- | :--- |
| `GameRepo` | `FindByID`, `FindByNotionPageID`, `FindBySteamAppID`, `FindByCleanTitle`, `Upsert`, `List`, `Delete`, `MarkPendingPush` |
| `MovieRepo` | `FindByID`, `FindByNotionPageID`, `FindByTmdbID`, `Upsert`, `List`, `Delete` |
| `SessionRepo` | `FindActiveSession`, `StartSession`, `CloseSession`, `GetRecentSessions` |
| `DailyPlaytimeRepo` | `RecordPlaytime`, `GetTimeSeries` |
| `AiSettingsRepo` | `GetSettings`, `UpdateSettings` (upsert atómico sobre `id = "default"`) |
| `AiEnrichmentRepo` | `FindByTarget`, `FindManyByTargets` (batch anti-N+1), `Upsert` |
| `AnalyticsRepo` / `BackupRepo` | Agregaciones de métricas/rachas y volcado JSON completo con credenciales enmascaradas |

#### Pipeline de CI/CD Paralelo

- **CI (`harness-ci.yml`):** Dos jobs paralelos con caché independiente — `go-daemon` (`go vet`, `go test -count=1 ./...`, build estático Linux) y `web-harness` (`bun install --frozen-lockfile`, `bun run check:all`, `bun run typecheck`, `bun run web:build`).
- **Release (`release.yml`):** `go_quality` y `web_quality` (extracción determinista de notas desde `artifacts/CHANGELOG.md`) en paralelo -> `build_daemon` y `build_web` en paralelo (GHCR `linux/amd64`, caché `type=gha` con `scope=daemon` y `scope=web`, tag `latest` restringido a tags estables sin `alpha`/`beta`/`rc`) -> `github_release` sin checkout adicional.

---

### ADR-001: Sincronización Bidireccional con Notion como SSoT

- **Estado:** Aceptado e implementado.
- **Contexto:** Los cambios locales de tiempo jugado y estado (`"Jugando"`) sobrescribían `lastSyncAt`, provocando que el guardia anti-loop descartara ediciones reales hechas en Notion. Además, Notion trunca `last_edited_time` a precisión de minuto (`:00.000Z`), omitiendo ediciones dentro del mismo minuto.
- **Decisión:**
  - Las escrituras locales de tiempo/estado no contaminan `lastSyncAt`; `lastSyncAt` solo avanza con `page.LastEditedTime` confirmado por Notion.
  - `NotionSyncService` aplica un **lookback de 2 minutos** sobre `last_edited_time`, comparación estructural (`hasGameDiff` / `hasMovieDiff`), lectura bajo demanda de bloques (`blocks.children`) para reseñas vacías y respeto al flag `pendingPush`.
  - `SyncCoordinator` serializa con un semáforo cancelable todas las operaciones entre `SyncGames`, `SyncMovies`, `SyncAllNotion`, `SyncSteamToNotion`, `SyncSingleGameToNotion`, `EnrichMovies` y `TriggerFull`.
  - `POST /api/sync/notion` ejecuta `forceFullSync: true` por defecto salvo que el caller envíe `false`; el botón **`Sync Notion`** ejecuta Pull (Notion SSoT) -> Push (Web/Steam).

### ADR-002: Resiliencia Docker, `scratch` y SQLite para Discos Lentos

- **Estado:** Aceptado e implementado.
- **Contexto:** En hosts con HDD o inicialización lenta del volumen `./data`, el contenedor anterior sufría fricción con locks de SQLite y tiempos de arranque prolongados; al migrar a `FROM scratch`, desaparecen shell, `wget` y herramientas externas para healthchecks.
- **Decisión:**
  - Activar pragmas WAL estrictos (`busy_timeout=15000`, `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=on`, `txlock=immediate`) y conexión única (`SetMaxOpenConns(1)`).
  - Levantar `net/http` inmediatamente detrás de `ReadinessGate`: `GET /healthz` y `/api/*` devuelven `503` con `status: "waiting_for_db"` mientras `WaitForDatabase` reintenta con backoff exponencial (`2s..15s`).
  - Incorporar el flag `-healthcheck` directamente en `services/daemon/cmd/daemon/main.go` (sonda HTTP local a `127.0.0.1:<PORT>/healthz` con timeout `3s`, antes de inicializar `slog`, config o SQLite) para el `HEALTHCHECK` en `FROM scratch` y `docker-compose.yml`.
  - Ejecutar `PRAGMA wal_checkpoint(TRUNCATE);` con timeout de `3s` durante el cierre ordenado antes de cerrar SQLite (`stop_grace_period: 35s`).
  - Endurecer `docker-compose.yml` con `init: true`, `security_opt: ["no-new-privileges:true"]`, rotación `json-file` (`10m` x `3`), límites de memoria y reintentos idempotentes (`GET`/`HEAD`) en el reverse proxy web.

### ADR-003: Plataforma Web Moderna y Presupuesto DOM

- **Estado:** Aceptado e implementado.
- **Contexto:** Las abstracciones manuales de modales, listeners continuos de scroll, menús desplegables fuera de Top Layer y el acoplamiento RPC con el backend degradaban accesibilidad, bundle size y mantenibilidad.
- **Decisión:**
  - Desacoplar `apps/web` de dependencias RPC del servidor usando `fetch()` nativo tipado (`apps/web/src/lib/api.ts`) y tipos locales (`types.ts`).
  - Adoptar **`<dialog>` nativo** en Top Layer (`DialogModal`, `ItemDetailModal`), **`popover="auto"`** con **CSS Anchor Positioning** en `CustomSelect`, **`color-scheme: light dark`** con View Transitions circulares, tarjetas `<article>` con `.card-action::after`, landmark `<search>`, `IntersectionObserver` en `ScrollToTop`, `toSorted()` y `decoding="async"`.
  - Mantener el presupuesto DOM en **`< 800` nodos óptimo** y **`< 1400` nodos fatal**.

### ADR-004: Arquitectura Multi-Proveedor de IA Soberana

- **Estado:** Propuesto (roadmap futuro; actualmente **Google Gemini** permanece como proveedor único activo por defecto).
- **Contexto:** Aunque Google Gemini cubre el enriquecimiento en español con alta calidad, existen escenarios que requieren inferencia offline/privada (**Ollama** local), ultra-baja latencia (**Groq**), optimización de costos (**DeepSeek**) y conmutación automática ante errores de cuota o red.
- **Decisión propuesta:**
  - Aprovechar el esquema ya preparado (`ai_settings` con `activeProvider`, `geminiApiKey`, `deepseekApiKey`, `groqApiKey`, `ollamaBaseUrl`, `selectedModel`, `temperature`; y `ai_enrichments` con `provider`, `modelUsed`, `rawResponse`).
  - Introducir una fábrica de adaptadores bajo una interfaz común de proveedor IA manteniendo compatibilidad directa con `GET /api/settings/ai`, `PUT /api/settings/ai` y `POST /api/settings/ai/test`.
  - Conmutar al proveedor secundario (Gemini) ante timeout, `ECONNREFUSED` o HTTP `429` antes de persistir el resultado en SQLite.

```mermaid
flowchart TD
    REQ["Solicitud de Enriquecimiento IA"] --> FACTORY["AiProviderFactory"]
    FACTORY --> ACTIVE["Proveedor Activo (Ollama / Groq / DeepSeek)"]
    ACTIVE -->|"Éxito"| DB[("Guardar en SQLite (ai_enrichments)")]
    ACTIVE -->|"Timeout / 429 / ECONNREFUSED"| FALLBACK["Fallback Secundario (Google Gemini)"]
    FALLBACK --> DB
```

### ADR-005: Migración Completada del Daemon a Go Puro y Excepción SQLite (`modernc.org/sqlite`)

- **Estado:** Aceptado e implementado (cutover completado; se retiraron el antiguo servidor TypeScript y la capa ORM previa).
- **Contexto:** El runtime TypeScript y el ORM anterior añadían consumo elevado de memoria, imágenes pesadas y fricción con locks sobre HDD lentos. Aunque `stack-go` prioriza PostgreSQL por defecto, este proyecto es single-user local-first y ya opera sobre un archivo SQLite WAL persistido en volumen (`entertainment.db`).
- **Decisión:**
  - Ejecutar el daemon exclusivamente desde `services/daemon/` con **Go puro (`CGO_ENABLED=0`)**, `net/http`, `log/slog` y contenedor `FROM scratch`.
  - **Excepción documentada de persistencia:** Mantener **SQLite** embebido mediante **`modernc.org/sqlite`** (cero CGO) para preservar compatibilidad directa con bases existentes y despliegues ligeros en volumen único.
  - Validar `DATABASE_URL` con `sqlite.StrictPragmas(true)` (rechazando `_pragma` o `;`), aplicar DSN determinista (`_busy_timeout=15000&_journal_mode=WAL&_synchronous=NORMAL&_foreign_keys=on&_txlock=immediate`), abrir con `SetMaxOpenConns(1)` y mantener migraciones idempotentes embebidas (`go:embed`) compatibles con el esquema histórico (`coverExpiryAt`, `coverLocalPath`, `pendingPush`, `completionDate`, `rating`, `summary`).
  - Reemplazar SDKs pesados de IA por llamadas REST directas `net/http` y añadir caché local de portadas en `COVERS_DIR` servida por `GET /api/media/notion/:entity/:id` con nombres SHA-256 anti-*path traversal*.

---

## Documentos Relacionados

- [Especificación de API](./api_spec.md)
- [Sistema de Diseño](./design_system.md)
- [Visión General del Proyecto](../project_overview.md)
