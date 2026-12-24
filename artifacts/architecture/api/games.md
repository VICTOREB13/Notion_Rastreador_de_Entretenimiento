---
title: API de Videojuegos
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, games, entretenimiento, hono, sqlite]
---

# API de Videojuegos (`/api/games`)

> Controlador: `packages/server/src/controllers/games.controller.ts`. Índice general y esquemas compartidos en [Especificación de API](../api_spec.md).

## Modelos

- **`Game` (`games`):** `id`, `notionPageId`, `title`, `cleanTitle`, `steamAppId`, `playtimeForever`, `playtimeNotion`, `hltbMain`, `hltbCompletionist`, `coverUrl`, `genres` (`string[]` en DTO), `notionGenres` (`string[]` en DTO; hace fallback a `genres` si está vacío), `rating`, `completedAt`, `completionDate`, `userNotes`, `personalSummary`, `summary`, `link`, `platform`, `status` (`"Por Jugar" | "Jugando" | "Jugado"`), `startDate`, `lastSyncAt`, `createdAt`, `updatedAt`.
- **`AiEnrichmentDto` (`ai_enrichments`, `targetType: "GAME"`):** `vibeTags: string[]`, `personalizedPitch: string`, `thematicTropes: string[]`, `completionEstimateWeeks?: number`.
- **Resolución de `:id`:** Los endpoints por identificador buscan primero por `id` (CUID/UUID) y luego por slug `cleanTitle`.

## Endpoints

### GET /api/games

- **Descripción:** Obtiene la lista paginada y filtrada de videojuegos con sus enriquecimientos de IA cargados por lote (`findManyByTargets`, sin N+1).
- **Query Params:**
  - `status?: string` (`"Por Jugar" | "Jugando" | "Jugado"`)
  - `search?: string` (búsqueda por título)
  - `limit?: number` (default `200`, min `1`, max `500`)
  - `offset?: number` (default `0`, min `0`)
  - `all?: boolean` (retorna todo el catálogo sin truncar; ajusta `pagination.limit = total` y `pagination.offset = 0`)
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": "cuid_game_1",
      "notionPageId": "uuid-page-1",
      "title": "Cyberpunk 2077",
      "cleanTitle": "cyberpunk 2077",
      "steamAppId": 1091500,
      "playtimeForever": 54.2,
      "playtimeNotion": 54.2,
      "hltbMain": 25.0,
      "hltbCompletionist": 103.0,
      "coverUrl": "https://cdn.akamai.steamstatic.com/...",
      "genres": ["RPG", "Acción", "Mundo Abierto"],
      "notionGenres": ["RPG", "Acción"],
      "rating": 4.5,
      "completedAt": "2024-03-15",
      "completionDate": "2024-03-15",
      "userNotes": "Excelente inmersión narrativa y jugabilidad.",
      "personalSummary": "Excelente inmersión narrativa y jugabilidad.",
      "summary": "Excelente inmersión narrativa y jugabilidad.",
      "link": "https://store.steampowered.com/app/1091500",
      "platform": "PC",
      "status": "Jugado",
      "startDate": "2026-09-15",
      "aiEnrichment": {
        "vibeTags": ["Distopía Neón", "Adrenalina Pura", "Cerebral"],
        "personalizedPitch": "Inmersión cruda en Night City perfecta para sesiones intensas nocturnas.",
        "thematicTropes": ["Ciberimplantes", "Mega-Corporaciones", "Anti-Héroe"],
        "completionEstimateWeeks": 3.5
      }
    }
  ],
  "pagination": { "total": 128, "limit": 200, "offset": 0 }
}
```
- **Errores:** `503 Service Unavailable` si SQLite aún no está listo (`status: "waiting_for_db"`).

### POST /api/games/sync

- **Descripción:** Dispara la sincronización incremental bajo demanda de videojuegos desde Notion (`notionSyncService.syncGames`) y emite el evento SSE `catalog_updated`.
- **Request Body (JSON, opcional):** `{ "forceFullSync"?: boolean }`
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "gamesProcessed": 14,
    "gamesUpdated": 3,
    "gamesCreated": 1,
    "durationMs": 420
  }
}
```
- **Errores:** `503 Service Unavailable` si SQLite aún está inicializando.

### GET /api/games/:id

- **Descripción:** Obtiene un videojuego por `id` (CUID/UUID) o `cleanTitle` slug, incluyendo géneros parseados, calificación, fechas, notas/resumen y enriquecimiento IA (`getParsedEnrichment`).
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": "cuid_game_1",
    "title": "Cyberpunk 2077",
    "cleanTitle": "cyberpunk 2077",
    "genres": ["RPG", "Acción", "Mundo Abierto"],
    "notionGenres": ["RPG", "Acción"],
    "rating": 4.5,
    "completedAt": "2024-03-15",
    "completionDate": "2024-03-15",
    "userNotes": "Excelente inmersión narrativa y jugabilidad.",
    "personalSummary": "Excelente inmersión narrativa y jugabilidad.",
    "summary": "Excelente inmersión narrativa y jugabilidad.",
    "aiEnrichment": {
      "vibeTags": ["Distopía Neón", "Adrenalina Pura"],
      "personalizedPitch": "Inmersión cruda en Night City...",
      "thematicTropes": ["Ciberimplantes", "Anti-Héroe"],
      "completionEstimateWeeks": 3.5
    }
  }
}
```
- **Errores:** `404 Not Found` (`{ "success": false, "error": "Videojuego con ID o slug '<id>' no encontrado" }`).

### GET /api/games/:id/enrichment

- **Descripción:** Recupera exclusivamente los metadatos contextuales de IA para un videojuego por `id` o `cleanTitle`.
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "vibeTags": ["Distopía Neón", "Adrenalina Pura"],
    "personalizedPitch": "Inmersión cruda en Night City...",
    "thematicTropes": ["Ciberimplantes", "Anti-Héroe"],
    "completionEstimateWeeks": 3.5
  }
}
```
- **Errores:** `404 Not Found` si el videojuego no existe o aún no tiene enriquecimiento guardado.

### POST /api/games/:id/enrich

- **Descripción:** Ejecuta el pipeline de enriquecimiento IA (`geminiEnricherService.enrichGame`) para un videojuego y emite el evento SSE `catalog_updated`. Si existe en caché SQLite, lo reutiliza salvo que `force: true`.
- **Request Body (JSON, opcional):**
```json
{
  "force": false,
  "model": "gemini-2.5-flash",
  "syncToNotion": false
}
```
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "gameId": "cuid_game_1",
    "title": "Cyberpunk 2077",
    "enrichment": {
      "vibeTags": ["Distopía Neón", "Adrenalina Pura"],
      "personalizedPitch": "Inmersión cruda en Night City...",
      "thematicTropes": ["Ciberimplantes", "Anti-Héroe"],
      "completionEstimateWeeks": 3.5
    },
    "cached": false
  }
}
```
- **Errores:** `404 Not Found` si el videojuego no existe; `500 Internal Server Error` si falla la inferencia IA.

---

## Documentos Relacionados

- [Índice de Especificación de API](../api_spec.md)
- [Arquitectura del Sistema](../architecture.md)
