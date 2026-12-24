---
title: API de Películas
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, movies, entretenimiento, go, sqlite]
---

# API de Películas (`/api/movies`)

> Controlador: `services/daemon/internal/features/movies/handler.go`. Índice general y esquemas compartidos en [Especificación de API](../api_spec.md).

## Modelos

- **`Movie` (`movies`):** `id`, `notionPageId`, `title`, `cleanTitle`, `tmdbId`, `posterUrl`, `coverExpiryAt`, `coverLocalPath`, `overview`, `genres` (`string[]` en DTO), `wikiUrl`, `status` (`"Por Ver" | "Viendo" | "Vista"`), `year`, `completionDate`, `rating`, `summary`, `lastSyncAt`, `createdAt`, `updatedAt`.
- **`AiEnrichmentDto` (`ai_enrichments`, `targetType: "MOVIE"`):** `vibeTags: string[]`, `personalizedPitch: string`, `thematicTropes: string[]`.
- **Resolución de `:id`:** Los endpoints por identificador buscan primero por `id` (CUID/UUID) y luego por slug `cleanTitle`.

## Endpoints

### GET /api/movies

- **Descripción:** Obtiene el catálogo paginado y filtrado de películas con metadatos de TMDB, Wikipedia y enriquecimiento IA por lote (`findManyByTargets`).
- **Query Params:**
  - `status?: string` (`"Por Ver" | "Viendo" | "Vista"`)
  - `search?: string`
  - `year?: number`
  - `limit?: number` (default `200`, min `1`, max `500`)
  - `offset?: number` (default `0`, min `0`)
  - `all?: boolean` (retorna todo el catálogo sin truncar; ajusta `pagination.limit = total` y `pagination.offset = 0`)
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": "cuid_movie_1",
      "notionPageId": "uuid-page-movie-1",
      "title": "Oppenheimer",
      "cleanTitle": "oppenheimer",
      "tmdbId": 872585,
      "posterUrl": "https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",
      "overview": "Historia del físico teórico estadounidense J. Robert Oppenheimer...",
      "genres": ["Drama", "Historia"],
      "wikiUrl": "https://es.wikipedia.org/wiki/Oppenheimer_(pel%C3%ADcula)",
      "status": "Vista",
      "year": 2023,
      "aiEnrichment": {
        "vibeTags": ["Tensión Intelectual", "Cine Histórico"],
        "personalizedPitch": "Una obra maestra sobre el peso del conocimiento y las consecuencias morales."
      }
    }
  ],
  "pagination": { "total": 45, "limit": 200, "offset": 0 }
}
```
- **Errores:** `503 Service Unavailable` si SQLite aún no está listo (`status: "waiting_for_db"`).

### GET /api/movies/:id

- **Descripción:** Obtiene una película por su `id` (CUID/UUID) o `cleanTitle` slug con metadatos TMDB y enriquecimiento IA.
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "id": "cuid_movie_1",
    "title": "Oppenheimer",
    "cleanTitle": "oppenheimer",
    "year": 2023,
    "aiEnrichment": {
      "vibeTags": ["Tensión Intelectual", "Cine de Autor"],
      "personalizedPitch": "Una obra maestra sobre el peso del conocimiento...",
      "thematicTropes": ["Destrucción Mutua", "Culpa Existencial"]
    }
  }
}
```
- **Errores:** `404 Not Found` (`{ "success": false, "error": "Película con ID o slug '<id>' no encontrada" }`).

### GET /api/movies/:id/enrichment

- **Descripción:** Recupera exclusivamente los metadatos contextuales de IA para una película por `id` o `cleanTitle`.
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "vibeTags": ["Tensión Intelectual", "Cine de Autor"],
    "personalizedPitch": "Una obra maestra sobre el peso del conocimiento...",
    "thematicTropes": ["Destrucción Mutua", "Culpa Existencial"]
  }
}
```
- **Errores:** `404 Not Found` si la película no existe o no cuenta con enriquecimiento guardado.

### POST /api/movies/:id/enrich

- **Descripción:** Ejecuta el enriquecimiento IA (`geminiEnricherService.enrichMovie`) para una película específica por `id` o slug, persiste en SQLite local y emite el evento SSE `catalog_updated`.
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
    "movieId": "cuid_movie_1",
    "title": "Oppenheimer",
    "enrichment": {
      "vibeTags": ["Tensión Intelectual", "Cine de Autor"],
      "personalizedPitch": "Una obra maestra sobre el peso del conocimiento...",
      "thematicTropes": ["Destrucción Mutua", "Culpa Existencial"]
    },
    "cached": false
  }
}
```
- **Errores:** `404 Not Found` si la película no existe; `500 Internal Server Error` ante error de inferencia IA.

### POST /api/movies/sync

- **Descripción:** Dispara la sincronización incremental bajo demanda del catálogo de películas desde Notion (`notionSyncService.syncMovies`) y emite el evento SSE `catalog_updated`.
- **Request Body (JSON, opcional):** `{ "forceFullSync"?: boolean }`
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "moviesProcessed": 8,
    "moviesUpdated": 2,
    "moviesCreated": 1,
    "durationMs": 310
  }
}
```
- **Errores:** `503 Service Unavailable` si SQLite aún está inicializando.

### POST /api/movies/enrich

- **Descripción:** Endpoint de compatibilidad para enriquecer una película pasando `movieId` en el body JSON; emite `catalog_updated` al completar.
- **Request Body (JSON):**
```json
{
  "movieId": "cuid_movie_1",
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
    "id": "cuid_movie_1",
    "tmdbId": 872585,
    "enriched": true,
    "enrichment": {
      "vibeTags": ["Tensión Intelectual", "Cine de Autor"],
      "personalizedPitch": "Una obra maestra sobre el peso del conocimiento..."
    },
    "cached": false
  }
}
```
- **Errores:** `400 Bad Request` si falta `movieId`; `404 Not Found` si no existe; `500 Internal Server Error` ante error de inferencia.

---

## Documentos Relacionados

- [Índice de Especificación de API](../api_spec.md)
- [Arquitectura del Sistema](../architecture.md)
