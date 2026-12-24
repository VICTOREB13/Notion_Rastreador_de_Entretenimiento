---
title: Visión General del Proyecto
tipo: overview
estado: activo
fecha: 2026-12-24
tags: [proyecto, overview, entretenimiento, monolito-modular, vsa, bun, nextjs, sqlite]
---

# Visión General: Notion Rastreador de Entretenimiento

> **Rol del Documento (SSoT del Negocio):** Mantiene la visión funcional vigente y el índice oficial de navegación de los Living Docs del proyecto.

## Alcance

**Notion Rastreador de Entretenimiento** es un monolito modular contenedorizado para sincronizar, consolidar, enriquecer con IA y visualizar colecciones personales de **Videojuegos** y **Películas**. Integra bases de datos relacionales de **Notion**, **Steam Web API**, **RAWG**, **TMDB**, **Wikipedia**, **HowLongToBeat**, **Prisma ORM** sobre **SQLite** embebido en modo WAL, un daemon backend reactivo con **Hono RPC** sobre **Bun**, enriquecimiento contextual con **Google Gemini** y un frontend web en **Next.js** con navegación *Header-First*, barra de filtros unificada en 2 niveles y reverse proxy resiliente con Server-Sent Events (SSE).

### Capacidades Nucleares

1. **Daemon Backend HTTP/RPC (`@repo/server`):**
   - Servidor Hono con exportación de `AppType` para Hono RPC tipado de extremo a extremo.
   - Sincronización bidireccional Notion ⇄ SQLite (`POST /api/sync/notion`, `POST /api/sync/trigger` y delta polling por `last_edited_time`) respetando candados manuales, comparación estructural en el mismo minuto y coalescencia anti-split-brain.
   - Monitoreo en tiempo real de Steam (`GET /api/live/status`, `POST /api/live/check`) con sesiones activas, debounce de gracia de 3 minutos y push automático hacia Notion.
   - Agregación de series temporales de juego, racha activa (`currentStreakDays`), métricas unificadas de cinefilia (`estimatedWatchTimeHours`, `movieCompletionRate`) y distribución cruzada de géneros (`genreDistribution`).
   - Enriquecimiento masivo en lote (`POST /api/enrich/batch`) con progreso vía SSE (`enrichment_progress`) y exportación de respaldos JSON (`GET /api/backup/export`).
2. **Persistencia Local-First (`@repo/database`):**
   - SQLite embebido (`./data/entertainment.db`) con Prisma ORM y pragmas WAL (`journal_mode = WAL`, `busy_timeout = 15000`), más arranque resiliente con `waitForDatabase()`.
   - Esquemas normalizados para `games`, `movies`, `game_sessions`, `daily_playtime`, `ai_settings` y `ai_enrichments`.
3. **Enriquecimiento IA Contextual:**
   - Análisis contextual estructurado con Google Gemini (`vibeTags`, `personalizedPitch`, `thematicTropes`, `completionEstimateWeeks`), temperatura determinista (`0.35`) y caché local en SQLite sin alterar columnas de Notion ni introducir consultas N+1.
   - Preparado a nivel de esquema (`ai_settings`, `ai_enrichments`) para futura arquitectura multi-proveedor soberana (Gemini, Groq, DeepSeek y Ollama).
4. **Showcase Web Responsiva (`@repo/web`):**
   - Aplicación web con Next.js (App Router), React, Tailwind CSS, TanStack Query y Lucide React.
   - Navegación *Header-First* de 2 filas (`BrandHeader`), indicadores duales de estado en vivo (`LiveGamingBadge` y badge SSE), Bento Grid semántico de videojuegos y películas, Hero contextual polimórfico (`AiRecommendationHero`), drawer de analíticas simétricas y modal de telemetría con sincronización Steam/Notion y respaldo JSON.
   - Barra unificada de filtros en 2 niveles (`CatalogHeader`): categorías, ordenamiento, buscador `<search>` (`Ctrl+K`), estados indivisibles, selector buscable de géneros con conteo y filtro de rangos de fechas.
   - Reverse proxy dinámico en runtime (`/api/[...path]/route.ts`) con streaming SSE (`/api/events`), reintentos idempotentes y fallback resiliente 502/503.
   - Presupuesto DOM controlado (`< 800` nodos óptimo en vista principal, `< 1400` límite fatal).
5. **Contenerización Docker y Publicación en GHCR:**
   - Orquestación con `docker-compose.yml` para despliegue en Dokploy o VPS mediante imágenes precompiladas en GHCR publicadas por tags semánticos `v*`.

## Índice

- [Arquitectura del Sistema](./architecture/architecture.md)
- [Especificación de API](./architecture/api_spec.md)
- [Sistema de Diseño](./architecture/design_system.md)
- [Changelog](./CHANGELOG.md)
- [Changelog Histórico v1](./CHANGELOG_v1.md)
