---
title: API de Live, Sincronización y Eventos SSE
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, sync, sse, steam, notion, entretenimiento]
---

# API de Live, Sincronización y Eventos SSE

> Controladores: `services/daemon/internal/features/live/handler.go`, `services/daemon/internal/features/sync/handler.go` y `services/daemon/internal/features/events/handler.go`. Índice general en [Especificación de API](../api_spec.md).

## Modelos

- **`LiveStatus` (`game_sessions`):** `{ isPlaying: boolean, game: { id, title, steamAppId, coverUrl?, sessionStartedAt?, sessionMinutes? } | null, debounceStatus: { inGracePeriod: boolean, gracePeriodRemainingSeconds: number } }`.
- **`SyncReport`:** Estadísticas agregadas por entidad (`games`, `movies`, `timestamp`) serializadas bajo `SyncCoordinator` (`services/daemon/internal/features/sync/coordinator.go`).
- **`SSEEvent`:** Eventos `text/event-stream` emitidos a todos los clientes suscritos al hub (`connected`, `catalog_updated`, `enrichment_progress`, `ping` cada 10s).

## Endpoints

### GET /api/live/status

- **Descripción:** Expone el estado actual de actividad de juego en Steam en vivo (`live.Service.Status()`) para activar el badge `LiveGamingBadge` y reflejar sesiones en curso.
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "isPlaying": true,
    "game": {
      "id": "cuid_game_1",
      "title": "Cyberpunk 2077",
      "steamAppId": 1091500,
      "coverUrl": "https://cdn.akamai.steamstatic.com/...",
      "sessionStartedAt": "2026-10-25T14:15:00.000Z",
      "sessionMinutes": 48
    },
    "debounceStatus": {
      "inGracePeriod": false,
      "gracePeriodRemainingSeconds": 0
    }
  }
}
```
*(Sin juego activo: `{ "isPlaying": false, "game": null, "debounceStatus": { "inGracePeriod": false, "gracePeriodRemainingSeconds": 0 } }`.)*

### POST /api/live/check

- **Descripción:** Ejecuta una comprobación forzada e inmediata del estado de actividad en vivo contra Steam Web API (`live.Service.Check()`).
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "isPlaying": true,
    "game": {
      "id": "cuid_game_1",
      "title": "Cyberpunk 2077",
      "steamAppId": 1091500
    },
    "debounceStatus": {
      "inGracePeriod": false,
      "gracePeriodRemainingSeconds": 0
    }
  }
}
```

### POST /api/sync/trigger

- **Descripción:** Dispara manualmente el empuje serializado (`SyncCoordinator.TriggerFull`) desde Steam y sesiones locales SQLite hacia Notion SSoT (`SteamPushService.SyncSteamToNotion`), incluyendo horas acumuladas, promoción `"Por Jugar" -> "Jugando"` y páginas `steam-auto-*`, seguido del enriquecimiento de metadatos de películas (`MovieMetadataService.EnrichMovies`).
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "message": "Sincronización manual completada con éxito.",
  "data": {
    "games": {
      "scannedSteam": 50,
      "updatedNotion": 2,
      "createdNotion": 0,
      "skippedLowPlaytime": 10,
      "errors": 0,
      "durationMs": 1420
    },
    "movies": {
      "moviesProcessed": 30,
      "moviesEnriched": 1,
      "moviesSkipped": 29,
      "errors": 0,
      "durationMs": 850
    },
    "timestamp": "2026-10-28T20:00:00.000Z"
  }
}
```
- **Errores:** `500 Internal Server Error` (`{ "success": false, "error": { "message": "Error al ejecutar la sincronización manual." } }`).

### POST /api/sync/notion

- **Descripción:** Dispara manualmente la reconciliación autoritativa serializada (`SyncCoordinator.SyncAllNotion`) desde Notion (SSoT) hacia SQLite local para videojuegos y películas (incluyendo reintento de empujes pendientes `retryPending`, lectura de bloques de reseñas, caché de portadas S3 y tolerancia por ítem). `NotionSyncService` emite el evento SSE `catalog_updated` (`entity`, `updated`, `created`, `deleted`) cuando `updated + created + deleted > 0`. Ejecuta `forceFullSync: true` por defecto salvo que el body indique explícitamente `false`.
- **Request Body (JSON, opcional):** `{ "forceFullSync"?: boolean }` (default `true`).
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "message": "Sincronización Notion ➔ App completada con éxito.",
  "data": {
    "games": {
      "processed": 117,
      "updated": 117,
      "created": 0,
      "deleted": 0,
      "blocksRead": 24,
      "errors": 0,
      "gamesProcessed": 117,
      "gamesUpdated": 117,
      "gamesCreated": 0,
      "gamesDeleted": 0,
      "durationMs": 950
    },
    "movies": {
      "processed": 45,
      "updated": 45,
      "created": 0,
      "deleted": 0,
      "blocksRead": 12,
      "errors": 0,
      "moviesProcessed": 45,
      "moviesUpdated": 45,
      "moviesCreated": 0,
      "moviesDeleted": 0,
      "durationMs": 420
    },
    "timestamp": "2026-11-01T20:00:00.000Z"
  }
}
```
- **Errores:** `500 Internal Server Error` (`{ "success": false, "error": { "message": "Error al sincronizar con Notion." } }`).
- **Respuesta `200 OK` sin credenciales Notion configuradas:** `{ "success": true, "skipped": true, "message": "Sincronización omitida: Notion no está configurado.", "data": { "games": {}, "movies": {}, "timestamp": "..." } }`.

### GET /api/events

- **Descripción:** Canal Server-Sent Events (SSE) gestionado por `events.Hub` para notificaciones reactivas en tiempo real hacia el cliente web. Mantiene la conexión abierta con un latido periódico (`ping`) cada 10 segundos y libera el recurso al cerrarse el contexto del request.
- **Cabeceras de respuesta:** `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`.
- **Eventos emitidos:**
  - `connected`: handshake inicial `{ "status": "connected", "clientId": "...", "timestamp": "..." }`.
  - `catalog_updated`: emitido tras sincronizar o enriquecer juegos/películas.
  - `enrichment_progress`: progreso unitario emitido durante `POST /api/enrich/batch`.
  - `ping`: keep-alive `{ "timestamp": "..." }` cada `10000 ms`.

---

## Documentos Relacionados

- [Índice de Especificación de API](../api_spec.md)
- [Arquitectura del Sistema](../architecture.md)
