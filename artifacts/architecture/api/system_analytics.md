---
title: API de Sistema, Analítica y Respaldo
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, healthz, analytics, backup, entretenimiento]
---

# API de Sistema, Analítica y Respaldo

> Rutas: `/healthz` en `services/daemon/cmd/daemon/main.go` y `packages/server/src/app.ts`; analítica, respaldo y caché de portadas Notion en `services/daemon/internal/features/{analytics,backup,media}/`. Índice general en [Especificación de API](../api_spec.md).

## Modelos

- **`HealthStatus`:** `{ status: "ok" | "waiting_for_db", dbReady: boolean, timestamp: string, uptime: number }`.
- **`AnalyticsPayload`:** Agregados sobre `games`, `movies`, `game_sessions` y `daily_playtime` (con `estimatedWatchTimeHours = watchedMovies * 2.0` y top 10 unificado `genreDistribution`).
- **`BackupSnapshot`:** Volcado completo de `games`, `movies`, `gameSessions`, `dailyPlaytime`, `aiEnrichments` y `aiSettings` (credenciales `geminiApiKey`, `deepseekApiKey`, `groqApiKey` enmascaradas como `"***"` o `null`).

## Endpoints

### GET /healthz

- **Descripción:** Healthcheck de infraestructura para Docker y monitoreo del daemon. Comprueba el estado `databaseReady` y consulta `SELECT name FROM sqlite_master WHERE type='table' AND name='games';` en SQLite.
- **Autenticación:** Pública.
- **Respuesta `200 OK`:**
```json
{
  "status": "ok",
  "dbReady": true,
  "timestamp": "2026-10-27T19:00:00.000Z",
  "uptime": 120.5
}
```
- **Respuesta `503 Service Unavailable` (SQLite inicializando o tabla ausente):**
```json
{
  "status": "waiting_for_db",
  "dbReady": false,
  "timestamp": "2026-10-27T19:00:00.000Z",
  "uptime": 3.2
}
```

### GET /api/analytics

- **Descripción:** Entrega métricas consolidadas de videojuegos y cinefilia, racha activa de juego, sesiones recientes, serie temporal diaria, top 5 juegos por horas y distribución unificada de géneros (top 10 cruzado).
- **Query Params:**
  - `days?: number` (default `30`, min `1`, max `365`)
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "summary": {
      "totalGames": 128,
      "totalPlaytimeHours": 1420.5,
      "completedGames": 34,
      "completionRate": 26.56,
      "totalMovies": 86,
      "watchedMovies": 62,
      "estimatedWatchTimeHours": 124.0,
      "movieCompletionRate": 72.09,
      "currentStreakDays": 5
    },
    "recentSessions": [
      {
        "id": "cuid_session_1",
        "gameTitle": "Cyberpunk 2077",
        "coverUrl": "https://cdn.akamai.steamstatic.com/...",
        "startedAt": "2026-10-25T14:15:00.000Z",
        "endedAt": "2026-10-25T15:30:00.000Z",
        "durationMinutes": 75,
        "isLive": false
      }
    ],
    "timeSeries": [
      { "date": "2026-10-23", "hours": 2.5 },
      { "date": "2026-10-24", "hours": 4.0 },
      { "date": "2026-10-25", "hours": 1.25 }
    ],
    "topGames": [
      { "id": "cuid_game_1", "title": "Cyberpunk 2077", "hours": 115.4, "coverUrl": "..." },
      { "id": "cuid_game_2", "title": "The Witcher 3", "hours": 98.2, "coverUrl": "..." }
    ],
    "genreDistribution": [
      { "genre": "Acción", "count": 42 },
      { "genre": "Drama", "count": 29 }
    ]
  }
}
```

### GET /api/backup/export

- **Descripción:** Genera y descarga un snapshot completo en JSON de las 6 tablas SQLite locales, enmascarando las claves API de `ai_settings`.
- **Cabeceras de respuesta:** `Content-Type: application/json; charset=utf-8`, `Content-Disposition: attachment; filename="notion-entertainment-backup.json"`.
- **Respuesta `200 OK`:**
```json
{
  "version": "1.0",
  "exportedAt": "2026-11-01T18:00:00.000Z",
  "counts": {
    "games": 117,
    "movies": 45,
    "gameSessions": 120,
    "dailyPlaytime": 90,
    "aiEnrichments": 55,
    "aiSettings": 1
  },
  "data": {
    "games": [],
    "movies": [],
    "gameSessions": [],
    "dailyPlaytime": [],
    "aiEnrichments": [],
    "aiSettings": []
  }
}
```
- **Errores:** `500 Internal Server Error` (`{ "success": false, "error": "Error al generar respaldo de base de datos: ..." }`).

### GET /api/media/notion/:entity/:id

- **Descripción:** Proxy y caché local de portadas de Notion/externas almacenadas en `COVERS_DIR`. Si la imagen no existe en disco o su firma S3/Notion expiró (`coverExpiryAt`), descarga la imagen remota (refrescando la URL desde Notion cuando corresponde), persiste `coverLocalPath` y `coverExpiryAt` en SQLite y la sirve con `Cache-Control`.
- **Parámetros de ruta:**
  - `entity`: `"games"` o `"movies"` (acepta singular `"game"` / `"movie"`).
  - `id`: identificador `id` o slug `cleanTitle`.
- **Cabeceras de respuesta:** `Content-Type: image/*`, `Cache-Control: public, max-age=3600`.
- **Respuesta `200 OK`:** Flujo binario de la imagen almacenada en caché local.
- **Errores:** `400 Bad Request` si `entity` es inválida; `404 Not Found` si la entidad o portada no existe; `502 Bad Gateway` si falla la descarga remota.

---

## Documentos Relacionados

- [Índice de Especificación de API](../api_spec.md)
- [Arquitectura del Sistema](../architecture.md)
