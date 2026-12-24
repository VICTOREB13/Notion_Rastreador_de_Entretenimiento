---
title: Especificación de API y Modelos de Datos
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, entretenimiento, sdd, vsa, hono, sqlite]
---

# Especificación de API y Modelos de Datos

> **Living Doc (Índice Particionado):** Resume los modelos compartidos de SQLite, el esquema de Notion y las integraciones externas, y enlaza a cada especificación de dominio donde residen los **25 contratos HTTP/SSE exactos** servidos por el daemon (`packages/server/src/app.ts` y `services/daemon/`).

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

### 1. Resumen de Tablas SQLite (`entertainment.db`, Prisma ORM)

| Tabla | Modelo Prisma | Dominio | Uso Principal |
| :--- | :--- | :--- | :--- |
| `games` | `Game` | Catálogo videojuegos | Sincronización Steam + Notion + HLTB |
| `movies` | `Movie` | Catálogo cine | Sincronización TMDB + Wikipedia + Notion |
| `game_sessions` | `GameSession` | Sesiones en vivo/históricas | Live tracker de Steam |
| `daily_playtime` | `DailyPlaytime` | Series agregadas por día | Analíticas y rachas |
| `ai_settings` | `AiSettings` | Configuración IA | Proveedor activo, modelo y claves |
| `ai_enrichments` | `AiEnrichment` | Fichas semánticas IA | `vibeTags`, pitch y tropos en caché |

- **Compuerta de Arranque SQLite:** Mientras `databaseReady === false` en `packages/server/src/app.ts`, `GET /healthz` y `/api/*` responden `503 Service Unavailable` con `status: "waiting_for_db"`.

#### Tabla `games` (`Game`)
- `id` (`String`, PK, CUID/UUID)
- `notionPageId` (`String`, Unique, Indexed)
- `title` (`String`), `cleanTitle` (`String`, Indexed)
- `steamAppId` (`Int?`, Indexed)
- `playtimeForever` (`Float`, default `0.0`), `playtimeNotion` (`Float`, default `0.0`)
- `hltbMain` (`Float?`), `hltbCompletionist` (`Float?`)
- `coverUrl` (`String?`), `coverExpiryAt` (`String?`), `coverLocalPath` (`String?`), `pendingPush` (`Boolean`, default `false`), `link` (`String?`), `platform` (`String`, default `"PC"`)
- `genres` (`String` JSON array, default `"[]"`), `notionGenres` (`String` JSON array, default `"[]"`)
- `rating` (`Float?`, escala `1.0` a `5.0`)
- `completedAt` (`String?`), `completionDate` (`String?`, alias histórico), `startDate` (`String?`)
- `userNotes` (`String?`), `personalSummary` (`String?`, alias), `summary` (`String?`, alias histórico)
- `status` (`String`: `"Por Jugar" | "Jugando" | "Jugado"`, default `"Por Jugar"`, Indexed)
- `lastSyncAt` (`DateTime?`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`)
- Relaciones: `sessions: GameSession[]`, `dailyPlaytime: DailyPlaytime[]`.
- Índices: `@@index([status, cleanTitle])`, `@@index([steamAppId])`, `@@index([notionPageId])`.

#### Tabla `movies` (`Movie`)
- `id` (`String`, PK, CUID/UUID)
- `notionPageId` (`String`, Unique, Indexed)
- `title` (`String`), `cleanTitle` (`String`, Indexed)
- `tmdbId` (`Int?`, Indexed)
- `posterUrl` (`String?`), `coverExpiryAt` (`String?`), `coverLocalPath` (`String?`), `pendingPush` (`Boolean`, default `false`), `overview` (`String?`), `wikiUrl` (`String?`)
- `genres` (`String` JSON array, default `"[]"`)
- `status` (`String`: `"Por Ver" | "Viendo" | "Vista"`, default `"Por Ver"`, Indexed)
- `year` (`Int?`), `lastSyncAt` (`DateTime?`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`)
- Índices: `@@index([status, cleanTitle])`, `@@index([tmdbId])`, `@@index([notionPageId])`.

#### Tabla `game_sessions` (`GameSession`)
- `id` (`String`, PK), `gameId` (`String`, FK -> `games.id` con `onDelete: Cascade`, Indexed)
- `steamAppId` (`Int?`), `startedAt` (`DateTime`, Indexed), `endedAt` (`DateTime?`)
- `durationMinutes` (`Int`, default `0`), `isLive` (`Boolean`, default `false`, Indexed)
- `createdAt` (`DateTime`), `updatedAt` (`DateTime`)
- Índices: `@@index([gameId, startedAt])`, `@@index([isLive])`.

#### Tabla `daily_playtime` (`DailyPlaytime`)
- `id` (`String`, PK), `date` (`String` `YYYY-MM-DD`, Indexed)
- `gameId` (`String`, FK -> `games.id` con `onDelete: Cascade`, Indexed)
- `minutes` (`Int`, default `0`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`)
- Restricciones e índices: `@@unique([date, gameId])`, `@@index([date])`.

#### Tabla `ai_enrichments` (`AiEnrichment`)
- `id` (`String`, PK), `targetType` (`"GAME" | "MOVIE"`, Indexed), `targetId` (`String`, Indexed)
- `vibeTags` (`String` JSON array, default `"[]"`), `personalizedPitch` (`String`)
- `thematicTropes` (`String` JSON array, default `"[]"`), `completionEstimateWeeks` (`Float?`)
- `provider` (`"gemini" | "deepseek" | "groq" | "ollama"`), `modelUsed` (`String`), `rawResponse` (`String?`)
- `createdAt` (`DateTime`), `updatedAt` (`DateTime`)
- Restricciones e índices: `@@unique([targetType, targetId])`, `@@index([targetType])`.

#### Tabla `ai_settings` (`AiSettings`)
- `id` (`String`, PK fijo `"default"`)
- `activeProvider` (`"gemini" | "deepseek" | "groq" | "ollama"`, default `"gemini"`)
- `geminiApiKey` (`String?`), `deepseekApiKey` (`String?`), `groqApiKey` (`String?`)
- `ollamaBaseUrl` (`String?`, default `"http://localhost:11434"`)
- `selectedModel` (`String`), `temperature` (`Float`)
- `createdAt` (`DateTime`), `updatedAt` (`DateTime`)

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
| `Portada` | `files` | URL de imagen de portada/banner |
| `Géneros` | `multi_select` | Lista de géneros |
| `Link` | `url` | Enlace oficial (Wikipedia o Steam Store) |
| `Plataforma` | `select` | Plataforma (`PC`, etc.) |
| `Estado` | `status` / `select` | `Por Jugar`, `Jugando`, `Jugado` |
| `Fecha de Inicio` | `date` | Fecha ISO `YYYY-MM-DD` |

> **Exclusividad Local de IA:** `vibeTags`, `personalizedPitch`, `thematicTropes` y `completionEstimateWeeks` se persisten **únicamente en SQLite local** y nunca crean ni modifican columnas en Notion.

#### Base de Datos: Películas (`DB_ID_MOVIES`)
| Propiedad Notion | Tipo Notion | Propósito / Formato |
| :--- | :--- | :--- |
| `Título` | `title` | Nombre de película, opcionalmente `Título (YYYY)` |
| `Portada` | `files` | URL del póster oficial en TMDB |
| `Sinopsis` / `Overview` | `rich_text` | Sinopsis de TMDB en español (separada de `Mi Resumen` / `Reseña` / bloques de usuario) |
| `Mi Resumen` / `Reseña` | `rich_text` / cuerpo | Opinión o reseña personal (respaldada por `blocks.children`) |
| `Géneros` | `select` / `multi_select` | Género principal o etiquetas |
| `Link` | `url` | URL a Wikipedia en español |
| `Año` | `number` | Año de estreno |
| `Estado` | `status` / `select` | `Por Ver`, `Viendo`, `Vista` |

---

### 3. APIs Externas Consumidas

- **Notion REST API (`https://api.notion.com/v1`):** Autenticación `Authorization: Bearer {NOTION_TOKEN}` con cabecera `Notion-Version`. Consulta delta vía `POST /databases/{database_id}/query` filtrando por `timestamp: "last_edited_time"` (`after` con lookback de 2 min) y mutación vía `POST /pages` y `PATCH /pages/{page_id}`.
- **Steam Web API (`https://api.steampowered.com`):** `IPlayerService/GetOwnedGames/v0001`, `ISteamUser/GetPlayerSummaries/v0002` (actividad en vivo) y Store API `store.steampowered.com/api/appdetails` (portadas y géneros en español).
- **TMDB API (`https://api.themoviedb.org`):** Búsqueda de películas en `es-ES` con título y año opcional.
- **Wikipedia OpenSearch API (`https://es.wikipedia.org/w/api.php`):** `action=opensearch&limit=1&namespace=0&format=json`.

---

## Documentos Relacionados

- [Arquitectura del Sistema](./architecture.md)
- [Sistema de Diseño](./design_system.md)
