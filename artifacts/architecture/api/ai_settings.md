---
title: API de Configuración, IA y Enriquecimiento en Lote
tipo: api_spec
estado: activo
fecha: 2026-12-24
tags: [proyecto, api-spec, ai, settings, gemini, entretenimiento]
---

# API de Configuración, IA y Enriquecimiento en Lote

> Controladores: `services/daemon/internal/features/settings/handler.go` y `services/daemon/internal/features/enrich/handler.go`. Índice general en [Especificación de API](../api_spec.md).

## Modelos

- **`AiSettings` (`ai_settings`):** `id` (`"default"`), `activeProvider` (`"gemini" | "deepseek" | "groq" | "ollama"`), `geminiApiKey`, `deepseekApiKey`, `groqApiKey`, `ollamaBaseUrl`, `selectedModel`, `temperature` (`0..2`). Las respuestas HTTP nunca devuelven API Keys en texto plano (solo booleanos `*Configured`).
- **`AiEnrichment` (`ai_enrichments`):** Caché local de resultados por `(targetType, targetId)` con `provider`, `modelUsed` y `rawResponse`.
- **Resiliencia en lectura:** Si la lectura de `aiSettingsRepository.getSettings()` falla, `GET /api/settings` y `GET /api/settings/ai` retornan un fallback en memoria con las banderas derivadas de variables de entorno (`process.env.GEMINI_MODEL` o `"gemini-2.5-flash"` y temperatura `0.35`).

## Endpoints

### GET /api/settings

- **Descripción:** Devuelve el estado booleano de conectividad de proveedores (Notion, Steam, RAWG, TMDB, Gemini), proveedor/modelo activo y uptime del daemon sin exponer secretos.
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "isNotionConnected": true,
    "isSteamConnected": true,
    "isRawgConnected": true,
    "isTmdbConnected": true,
    "isGeminiConnected": true,
    "activeProvider": "gemini",
    "activeModel": "gemini-2.5-flash",
    "daemonOnline": true,
    "uptime": 120.5
  }
}
```

### GET /api/settings/ai

- **Descripción:** Retorna la configuración del selector de IA con banderas booleanas de claves configuradas y catálogo de proveedores soportados.
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "activeProvider": "gemini",
    "selectedModel": "gemini-2.5-flash",
    "temperature": 0.35,
    "geminiConfigured": true,
    "deepseekConfigured": false,
    "groqConfigured": false,
    "ollamaBaseUrl": "http://localhost:11434",
    "availableProviders": [
      { "id": "gemini", "label": "Google Gemini", "defaultModel": "gemini-2.5-flash" },
      { "id": "deepseek", "label": "DeepSeek API", "defaultModel": "deepseek-chat" },
      { "id": "groq", "label": "Groq LPU", "defaultModel": "llama-3.3-70b-versatile" },
      { "id": "ollama", "label": "Ollama Local", "defaultModel": "llama3.2:latest" }
    ]
  }
}
```

### PUT /api/settings/ai

- **Descripción:** Persiste cambios de proveedor activo, modelo, temperatura (`0..2`), URL de Ollama o API Keys mediante `aiSettingsRepository.updateSettings`.
- **Request Body (JSON):**
```json
{
  "activeProvider": "gemini",
  "selectedModel": "gemini-2.5-flash",
  "temperature": 0.35,
  "geminiApiKey": "AIzaSy...",
  "deepseekApiKey": "sk-...",
  "groqApiKey": "gsk_...",
  "ollamaBaseUrl": "http://localhost:11434"
}
```
*(Todos los campos son opcionales.)*
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "message": "Configuración de IA actualizada y verificada con éxito."
}
```
- **Errores:** `400 Bad Request` si la validación del payload falla.

### POST /api/settings/ai/test

- **Descripción:** Valida conectividad y credenciales contra Google Gemini (`geminiClient.testConnection`). Acepta `apiKey` y `model` opcionales en el body para probar valores antes de guardarlos.
- **Request Body (JSON, opcional):**
```json
{
  "apiKey": "AIzaSy...",
  "model": "gemini-2.5-flash"
}
```
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "connected": true,
  "provider": "gemini",
  "model": "gemini-2.5-flash"
}
```

### POST /api/enrich/batch

- **Descripción:** Procesa secuencialmente el enriquecimiento IA para videojuegos y/o películas pendientes (balanceando ambos tipos cuando `targetType === "ALL"`), respetando rate limits con `delayMs`, emitiendo progreso vía SSE (`enrichment_progress`) y disparando `catalog_updated` si hubo al menos un éxito.
- **Request Body (JSON, opcional):**
  - `limit?: number` (default `10`, min `1`, max `100`)
  - `delayMs?: number` (default `1000`, min `0`, max `5000`)
  - `targetType?: "ALL" | "GAME" | "MOVIE"` (default `"ALL"`)
  - `force?: boolean` (default `false`)
  - `model?: string` (opcional)
- **Respuesta `200 OK`:**
```json
{
  "success": true,
  "data": {
    "totalPending": 5,
    "processed": 5,
    "success": 5,
    "errors": 0,
    "details": [
      {
        "id": "cuid_game_1",
        "title": "Portal 2",
        "type": "GAME",
        "success": true
      }
    ]
  }
}
```
*(Cada ítem fallido incluye `success: false` y `error: string`.)*

---

## Documentos Relacionados

- [Índice de Especificación de API](../api_spec.md)
- [Arquitectura del Sistema](../architecture.md)
