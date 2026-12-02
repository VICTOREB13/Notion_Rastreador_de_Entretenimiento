---
tipo: overview
proyecto: Notion_Rastreador_de_Entretenimiento
version: v2.7.0
estado: activo
fecha: 2026-12-01
tags: [proyecto, overview, entretenimiento, modular-monolith, vsa, bun, nextjs, sqlite]
---

# 🚀 Visión General del Proyecto: Notion Rastreador de Entretenimiento

> **Rol del Documento (SSoT del Negocio):** Mantiene la visión funcional vigente y el índice oficial de navegación del proyecto bajo la **Arquitectura VE-CORE (Victor Engineer Core)**.

## 📖 ¿Qué hace el proyecto?

**Notion Rastreador de Entretenimiento** es un monolito modular contenedorizado diseñado para sincronizar, consolidar, enriquecer con IA y visualizar colecciones personales de **Videojuegos** y **Películas**. Integra bases de datos relacionales de **Notion**, la API de **Steam**, **Prisma ORM** sobre **SQLite embebido** en modo WAL, un daemon backend reactivo con **Hono RPC** en Bun, enriquecimiento contextual inteligente con **Gemini 2.5 Flash**, y un frontend de **Showcase Web** en **Next.js 16** con navegación *Header-First*, barra de filtros unificada en 2 niveles, selector buscable de géneros, filtro de rangos de fechas y reverse proxy resiliente con Server-Sent Events (SSE).

### Capacidades Nucleares:
1. **Microservicio Backend Daemon (`@repo/server`):**
   - Servidor Hono con exportación de `AppType` para Hono RPC totalmente tipado de extremo a extremo.
   - Sincronización bidireccional Notion ⇄ SQLite (`POST /api/sync/notion` y delta polling por `last_edited_time`) respetando candados manuales y coalescencia anti-split-brain.
   - Monitoreo en tiempo real de Steam (`POST /api/sync/trigger`, sesiones activas con debounce de gracia de 3 min).
   - Agregación de series temporales de juego, racha activa (`streakDays`) y métricas unificadas de cinefilia (`estimatedWatchTimeHours`, `movieCompletionRate`, top géneros cruzados).
   - Enriquecimiento masivo en lote (`POST /api/enrich/batch`) y exportación de respaldos JSON (`GET /api/backup/export`).
2. **Capa de Persistencia Local-First (`@repo/database`):**
   - SQLite embebido (`./data/entertainment.db`) con Prisma ORM y pragmas WAL (`journal_mode = WAL`, `busy_timeout = 5000`).
   - Esquemas normalizados para `games`, `movies`, `game_sessions`, `daily_playtime`, `ai_enrichments` y `ai_settings`.
3. **Pipeline de Enriquecimiento con Gemini 2.5 Flash:**
   - Análisis contextual con `@google/genai` (`vibeTags`, `personalizedPitch`, `thematicTropes`, `completionEstimateWeeks`) con temperatura determinista (`0.35`) y caché local anti-N+1.
4. **Showcase Web Personal (`@repo/web`):**
   - Aplicación responsiva en Next.js 16 (App Router + Turbopack), Tailwind CSS v4 y Lucide React.
   - Navegación *Header-First*, Bento Grid de Videojuegos y Películas, Hero Contextual polimórfico (`AiRecommendationHero`), Modal Drawer de Analíticas simétricas y Modal de Telemetría con disparadores de sincronización Steam/Notion y respaldo JSON.
   - Barra unificada de filtros en 2 niveles: categorías, ordenamiento, búsqueda con `<kbd>Ctrl+K</kbd>`, estados indivisibles, selector buscable de géneros con conteo y filtro de años (`DATE_RANGE_OPTIONS`).
   - Reverse proxy dinámico en runtime (`/api/[...path]/route.ts`) con streaming SSE (`/api/events`) y fallback resiliente 502.
   - Presupuesto DOM estrictamente controlado (`< 800` nodos en vista principal).
5. **Contenerización y Despliegue en Dokploy:**
   - Orquestación con `docker-compose.yml` usando imágenes GHCR multi-stage con pipeline de release activado por tags `v*`.

---

## 🗺️ Índice Oficial de Artefactos

### 🟢 Artefactos Vivos (Perpetuos / SSoT - Zero-Touch Policy)
- **Arquitectura del Sistema:** [[PRJ_Notion_Rastreador_de_Entretenimiento_architecture|Arquitectura del Sistema]]
- **Diagrama Interactivo (Archify):** [[PRJ_Notion_Rastreador_de_Entretenimiento_architecture_diagram.html|Diagrama de Arquitectura Interactivo (HTML)]]
- **Abstracciones de Código:** [[PRJ_Notion_Rastreador_de_Entretenimiento_abstractions|Abstracciones y Data Seams]]
- **Contratos de Datos (API):** [[PRJ_Notion_Rastreador_de_Entretenimiento_api_spec|Especificación de API y Modelos SQLite]]
- **Sistema de Diseño (Design System):** [[PRJ_Notion_Rastreador_de_Entretenimiento_design_system|Sistema de Diseño y Tokens UI/UX]]

### 🟡 Artefactos Delta y Historial
- **Plan de Implementación:** [[PRJ_Notion_Rastreador_de_Entretenimiento_implementation_plan|Plan de Implementación (Iteración Activa)]]
- **Checklist de Tareas:** [[PRJ_Notion_Rastreador_de_Entretenimiento_task|Checklist de Tareas Atómicas]]
- **Historial de Cambios SemVer:** [[PRJ_Notion_Rastreador_de_Entretenimiento_changelog_v1|Changelog Oficial (v1 / v2)]]
- **Último Quality Gate:** [[PRJ_Notion_Rastreador_de_Entretenimiento_audit_report|Reporte de Auditoría y Quality Gate]]
