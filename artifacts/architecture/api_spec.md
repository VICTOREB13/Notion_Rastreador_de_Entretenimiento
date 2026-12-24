---
title: Especificación de API y Modelos de Datos
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, entretenimiento, sdd, vsa, go, sqlite]
---

# Especificación de API y Modelos de Datos

> **Living Doc (Índice Particionado):** Resume los modelos compartidos de SQLite, el esquema de Notion y las integraciones externas, y enlaza a cada especificación de dominio donde residen los **25 contratos HTTP/SSE exactos** servidos exclusivamente por el daemon Go (`services/daemon/`).

## Dominios

Cada endpoint existe en una sola fuente canónica dentro de `./api/`:

| Dominio | Ruta Base | Endpoints | Documento |
| :--- | :--- | :---: | :--- |
| **Videojuegos** | `/api/games` | 5 | [API de Videojuegos](./api/games.md) |
| **Películas** | `/api/movies` | 6 | [API de Películas](./api/movies.md) |
| **Live, Sync y Eventos SSE** | `/api/live`, `/api/sync`, `/api/events` | 5 | [API de Live, Sync y Eventos](./api/sync_live.md) |
| **Configuración, IA y Batch** | `/api/settings`, `/api/enrich` | 5 | [API de Configuración e IA](./api/ai_settings.md) |
| **Sistema, Analítica, Respaldo y Media** | `/healthz`, `/api/analytics`, `/api/backup`, `/api/media` | 4 | [API de Sistema y Analítica](./api/system_analytics.md) |

---

## Modelos Compartidos

### 1. Resumen de Tablas SQLite (`entertainment.db`, `modernc.org/sqlite`)

| Tabla | Entidad Go (`internal/domain`) | Dominio | Uso Principal |
| :--- | :--- | :--- | :--- |
| `games` | `Game` | Catálogo videojuegos | Sincronización Steam + Notion + HLTB |
| `movies` | `Movie` | Catálogo cine | Sincronización TMDB + Wikipedia + Notion |
| `game_sessions` | `GameSession` | Sesiones en vivo/históricas | Live tracker de Steam |
| `daily_playtime` | `DailyPlaytime` | Series agregadas por día | Analíticas y rachas |
| `ai_settings` | `AiSettings` | Configuración IA | Proveedor activo, modelo y claves |
| `ai_enrichments` | `AiEnrichment` | Fichas semánticas IA | `vibeTags`, pitch y tropos en caché |

- **Compuerta de Arranque SQLite:** Mientras `ReadinessGate.IsReady()` sea `false` en `services/daemon/internal/platform/httpx/readiness.go` (conectada en `services/daemon/cmd/daemon/main.go`), `GET /healthz` y `/api/*` responden `503 Service Unavailable` con `status: "waiting_for_db"`.

#### Tabla `games` (`Game`)
- `id` (`TEXT`, PK)
- `notionPageId` (`TEXT`, Unique, Indexed)
- `title` (`TEXT`), `cleanTitle` (`TEXT`, Indexed)
- `steamAppId` (`INTEGER?`, Indexed)
- `playtimeForever` (`REAL`, default `0.0`), `playtimeNotion` (`REAL`, default `0.0`)
- `hltbMain` (`REAL?`), `hltbCompletionist` (`REAL?`)
- `coverUrl` (`TEXT?`), `coverExpiryAt` (`TEXT?`), `coverLocalPath` (`TEXT?`), `pendingPush` (`INTEGER`, boolean default `0`), `link` (`TEXT?`), `platform` (`TEXT`, default `"PC"`)
- `genres` (`TEXT` JSON array, default `"[]"`), `notionGenres` (`TEXT` JSON array, default `"[]"`)
- `rating` (`REAL?`, escala `1.0` a `5.0`)
- `completedAt` (`TEXT?`), `completionDate` (`TEXT?`, alias histórico), `startDate` (`TEXT?`)
- `userNotes` (`TEXT?`), `personalSummary` (`TEXT?`, alias), `summary` (`TEXT?`, alias histórico)
- `status` (`TEXT`: `"Por Jugar" | "Jugando" | "Jugado"`, default `"Por Jugar"`, Indexed)
- `lastSyncAt` (`INTEGER?`), `createdAt` (`INTEGER`), `updatedAt` (`INTEGER`)
- Relaciones: `sessions: GameSession[]`, `dailyPlaytime: DailyPlaytime[]`.
- Índices: `(status, cleanTitle)`, `(steamAppId)`, `(notionPageId)`.

#### Tabla `movies` (`Movie`)
- `id` (`TEXT`, PK)
- `notionPageId` (`TEXT`, Unique, Indexed)
- `title` (`TEXT`), `cleanTitle` (`TEXT`, Indexed)
- `tmdbId` (`INTEGER?`, Indexed)
- `posterUrl` (`TEXT?`), `coverExpiryAt` (`TEXT?`), `coverLocalPath` (`TEXT?`), `pendingPush` (`INTEGER`, boolean default `0`), `overview` (`TEXT?`), `wikiUrl` (`TEXT?`)
- `genres` (`TEXT` JSON array, default `"[]"`)
- `status` (`TEXT`: `"Por Ver" | "Viendo" | "Vista"`, default `"Por Ver"`, Indexed)
- `year` (`INTEGER?`), `completionDate` (`TEXT?`), `rating` (`REAL?`, escala `1.0` a `5.0`), `summary` (`TEXT?`)
- `lastSyncAt` (`INTEGER?`), `createdAt` (`INTEGER`), `updatedAt` (`INTEGER`)
- Índices: `(status, cleanTitle)`, `(tmdbId)`, `(notionPageId)`.

#### Tabla `game_sessions` (`GameSession`)
- `id` (`TEXT`, PK), `gameId` (`TEXT`, FK -> `games.id` con `ON DELETE CASCADE`, Indexed)
- `steamAppId` (`INTEGER?`), `startedAt` (`INTEGER`, Indexed), `endedAt` (`INTEGER?`)
- `durationMinutes` (`INTEGER`, default `0`), `isLive` (`INTEGER`, boolean default `0`, Indexed)
- `createdAt` (`INTEGER`), `updatedAt` (`INTEGER`)
- Índices: `(gameId, startedAt)`, `(isLive)`.

#### Tabla `daily_playtime` (`DailyPlaytime`)
- `id` (`TEXT`, PK), `date` (`TEXT` `YYYY-MM-DD`, Indexed)
- `gameId` (`TEXT`, FK -> `games.id` con `ON DELETE CASCADE`, Indexed)
- `minutes` (`INTEGER`, default `0`), `createdAt` (`INTEGER`), `updatedAt` (`INTEGER`)
- Restricciones e índices: `UNIQUE(date, gameId)`, `(date)`.

#### Tabla `ai_enrichments` (`AiEnrichment`)
- `id` (`TEXT`, PK), `targetType` (`"GAME" | "MOVIE"`, Indexed), `targetId` (`TEXT`, Indexed)
- `vibeTags` (`TEXT` JSON array, default `"[]"`), `personalizedPitch` (`TEXT`)
- `thematicTropes` (`TEXT` JSON array, default `"[]"`), `completionEstimateWeeks` (`REAL?`)
- `provider` (`"gemini" | "deepseek" | "groq" | "ollama"`), `modelUsed` (`TEXT`), `rawResponse` (`TEXT?`)
- `createdAt` (`INTEGER`), `updatedAt` (`INTEGER`)
- Restricciones e índices: `UNIQUE(targetType, targetId)`, `(targetType)`.

#### Tabla `ai_settings` (`AiSettings`)
- `id` (`TEXT`, PK fijo `"default"`)
- `activeProvider` (`"gemini" | "deepseek" | "groq" | "ollama"`, default `"gemini"`)
- `geminiApiKey` (`TEXT?`), `deepseekApiKey` (`TEXT?`), `groqApiKey` (`TEXT?`)
- `ollamaBaseUrl` (`TEXT?`, default `"http://localhost:11434"`)
- `selectedModel` (`TEXT`), `temperature` (`REAL`, default `0.35`)
- `createdAt` (`INTEGER`), `updatedAt` (`INTEGER`)

---

### 2. Mapeo de Propiedades de Notion

#### Base de Datos: Videojuegos (`DB_ID_GAMES`)
| Propiedad Notion | Tipo Notion | Propósito / Formato |
| :--- | :--- | :--- |
| `Título` | `title` | Nombre principal del videojuego |
| `Steam ID` | `number` | AppID numérico de Steam |
| `Horas Jugadas` | `number` | Horas totales con 1 decimal |
| `HLTB Principal` | `number` | Horas estimadas historia principal |
| `HLTB Completista` | `number` | Horas estimadas 100% completista |
| `Portada` | `files` | URL de imagen de portada/banner (con caché local si es efímera S3) |
| `Géneros` | `multi_select` | Lista de géneros |
| `Link` | `url` | Enlace oficial (Wikipedia o Steam Store) |
| `Plataforma` | `select` | Plataforma (`PC`, etc.) |
| `Estado` | `status` / `select` | `Por Jugar`, `Jugando`, `Jugado` |
| `Fecha de Inicio` | `date` | Fecha ISO `YYYY-MM-DD` |
| `Fecha de Culminación` | `date` | Fecha ISO `YYYY-MM-DD` |
| `Calificación` | `number` / `select` | Escala `1.0` a `5.0` |
| `Mi Resumen` / `Reseña` | `rich_text` / cuerpo | Opinión o reseña personal (respaldada por `blocks.children`) |

> **Exclusividad Local de IA:** `vibeTags`, `personalizedPitch`, `thematicTropes` y `completionEstimateWeeks` se persisten **únicamente en SQLite local** y nunca crean ni modifican columnas en Notion.

#### Base de Datos: Películas (`DB_ID_MOVIES`)
| Propiedad Notion | Tipo Notion | Propósito / Formato |
| :--- | :--- | :--- |
| `Título` | `title` | Nombre de película, opcionalmente `Título (YYYY)` |
| `Portada` | `files` | URL del póster oficial en TMDB (con caché local si es efímera S3) |
| `Sinopsis` / `Overview` | `rich_text` | Sinopsis de TMDB en español (separada de `Mi Resumen` / `Reseña` / bloques de usuario) |
| `Mi Resumen` / `Reseña` | `rich_text` / cuerpo | Opinión o reseña personal (respaldada por `blocks.children`) |
| `Calificación` | `number` / `select` | Escala `1.0` a `5.0` |
| `Fecha de Culminación` | `date` | Fecha ISO `YYYY-MM-DD` |
| `Géneros` | `select` / `multi_select` | Género principal o etiquetas |
| `Link` | `url` | URL a Wikipedia en español |
| `Año` | `number` | Año de estreno |
| `Estado` | `status` / `select` | `Por Ver`, `Viendo`, `Vista` |

---

### 3. APIs Externas Consumidas

- **Notion REST API (`https://api.notion.com/v1`):** Autenticación `Authorization: Bearer {NOTION_TOKEN}` con cabecera `Notion-Version`. Consulta delta vía `POST /databases/{database_id}/query` filtrando por `timestamp: "last_edited_time"` (`after` con lookback de 2 min), lectura de reseñas vía `blocks.children` y mutación vía `POST /pages` y `PATCH /pages/{page_id}`.
- **Steam Web API (`https://api.steampowered.com`):** `IPlayerService/GetOwnedGames/v0001`, `ISteamUser/GetPlayerSummaries/v0002` (actividad en vivo) y Store API `store.steampowered.com/api/appdetails` (portadas y géneros en español).
- **TMDB API (`https://api.themoviedb.org`):** Búsqueda de películas en `es-ES` con título y año opcional.
- **Wikipedia OpenSearch API (`https://es.wikipedia.org/w/api.php`):** `action=opensearch&limit=1&namespace=0&format=json`.

---

## Documentos Relacionados

- [Arquitectura del Sistema](./architecture.md)
- [Sistema de Diseño](./design_system.md)
