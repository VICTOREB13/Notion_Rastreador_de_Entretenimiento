---
title: Visión General del Proyecto
tipo: overview
estado: activo
fecha: 2026-12-24
tags: [proyecto, overview, entretenimiento, monolito-modular, vsa, go, nextjs, sqlite]
---

# Visión General: Notion Rastreador de Entretenimiento

> **Rol del Documento (SSoT del Negocio):** Mantiene la visión funcional vigente y el índice oficial de navegación de los Living Docs del proyecto.

## Alcance

**Notion Rastreador de Entretenimiento** es un monolito modular contenedorizado para sincronizar, consolidar, enriquecer con IA y visualizar colecciones personales de **Videojuegos** y **Películas**. Integra bases de datos relacionales de **Notion** como fuente de verdad autoritativa (SSoT), **Steam Web API**, **RAWG**, **TMDB**, **Wikipedia**, **HowLongToBeat**, un daemon backend en **Go puro** (`services/daemon/`) sobre **SQLite** embebido en modo WAL (`modernc.org/sqlite`), enriquecimiento contextual con **Google Gemini** y una vitrina web standalone en **Next.js** (`apps/web/`) con tipografía variable **Allo Friendly**, barra de filtros unificada en 2 niveles y reverse proxy dinámico con Server-Sent Events (SSE).

### Capacidades Nucleares

1. **Daemon Backend HTTP en Go Puro (`services/daemon`):**
   - Servidor estático `CGO_ENABLED=0` basado en `net/http` (`ServeMux` con patrones de verbo), logs estructurados JSON (`log/slog`), flag `-healthcheck` para sondas en imagen `scratch` y *checkpoint* WAL (`PRAGMA wal_checkpoint(TRUNCATE)`) en cierre ordenado.
   - Motor de sincronización Notion-first serializado vía `SyncCoordinator` (semáforo cancelable por contexto): reconciliación autoritativa (`POST /api/sync/notion`, `POST /api/sync/trigger`, `POST /api/games/sync`, `POST /api/movies/sync`) con lookback de 2 minutos sobre `last_edited_time`, comparación estructural en el mismo minuto, lectura de bloques de reseñas y caché local de portadas S3 (`GET /api/media/notion/:entity/:id`).
   - Monitoreo en tiempo real de Steam (`GET /api/live/status`, `POST /api/live/check`) con sesiones activas, debounce de gracia de 3 minutos y push automático serializado hacia Notion.
   - Agregación de series temporales de juego, racha activa (`currentStreakDays`), métricas unificadas de cinefilia (`estimatedWatchTimeHours`, `movieCompletionRate`) y distribución cruzada de géneros (`genreDistribution`).
   - Enriquecimiento masivo en lote (`POST /api/enrich/batch`) con progreso vía SSE (`enrichment_progress`) y exportación de respaldos JSON (`GET /api/backup/export`).
2. **Persistencia Local-First (`services/daemon/internal/adapters/sqlite`):**
   - SQLite embebido (`/app/data/entertainment.db` en Docker) mediante el driver pure-Go `modernc.org/sqlite`, pragmas estrictos WAL (`busy_timeout=15000`, `synchronous=NORMAL`, `foreign_keys=on`, `txlock=immediate`), conexión única (`SetMaxOpenConns(1)`), migraciones embebidas idempotentes (`go:embed`) y arranque resiliente con `WaitForDatabase()` + `ReadinessGate`.
   - Esquemas normalizados para `games`, `movies`, `game_sessions`, `daily_playtime`, `ai_settings` y `ai_enrichments`.
3. **Enriquecimiento IA Contextual:**
   - Análisis contextual estructurado con Google Gemini vía REST (`responseMimeType: "application/json"`), generando `vibeTags`, `personalizedPitch`, `thematicTropes` y `completionEstimateWeeks` con temperatura determinista (`0.35`) y caché local en SQLite sin alterar columnas de Notion ni introducir consultas N+1.
   - Preparado a nivel de esquema (`ai_settings`, `ai_enrichments`) para futura arquitectura multi-proveedor soberana (Gemini, Groq, DeepSeek y Ollama).
4. **Vitrina Web Standalone (`@repo/web` / `apps/web`):**
   - Aplicación web con Next.js (App Router, `output: "standalone"`), React, Tailwind CSS, TanStack Query y Lucide React, desacoplada de dependencias RPC del backend.
   - Tipografía variable **Allo Friendly** (`AlloVariableFriendly.woff2`), navegación *Header-First* de 2 filas (`BrandHeader`), indicadores duales de estado en vivo (`LiveGamingBadge` y badge SSE), tarjetas limpias con los 6 datos protagonistas, Hero contextual polimórfico (`AiRecommendationHero`), drawer de analíticas simétricas y modal de telemetría con sincronización Steam/Notion y respaldo JSON.
   - Barra unificada de filtros en 2 niveles (`CatalogHeader`): categorías, ordenamiento (incluyendo fecha de culminación), buscador `<search>` (`Ctrl+K`), estados indivisibles, selector buscable de géneros con conteo y filtro de rangos de fechas.
   - Reverse proxy dinámico en runtime (`/api/[...path]/route.ts`) con streaming SSE (`/api/events`), reintentos idempotentes y respuestas controladas 502/503 sin rewrites estáticos en `next.config.mjs`.
   - Presupuesto DOM controlado (`< 800` nodos óptimo en vista principal, `< 1400` límite fatal).
5. **Contenerización Docker, CI Paralelo y Publicación en GHCR:**
   - Daemon empaquetado sobre `FROM scratch` y vitrina sobre **Bun** Alpine standalone no-root (`nextjs:nodejs`, cero Node en contenedores), contextos mínimos `.dockerignore`, `docker-compose.yml` endurecido (logging rotado, `init`, `no-new-privileges`, `stop_grace_period`, límites de memoria) y workflows paralelos con caché en GitHub Actions y GHCR.

## Índice

- [Arquitectura del Sistema](./architecture/architecture.md)
- [Especificación de API](./architecture/api_spec.md)
- [Sistema de Diseño](./architecture/design_system.md)
- [Changelog](./CHANGELOG.md)
- [Changelog Histórico v1](./CHANGELOG_v1.md)
