---
tipo: arquitectura
proyecto: Notion_Rastreador_de_Entretenimiento
estado: activo
stack_pack: stack-enterprise
stack_principal: [Bun, Hono, Next.js, Prisma, SQLite]
diagrama_html: PRJ_Notion_Rastreador_de_Entretenimiento_architecture_diagram.html
tags: [proyecto, arquitectura, entretenimiento, modular-monolith, vsa, bun, hono, sqlite]
---

# 🏗️ Arquitectura del Sistema: Notion Rastreador de Entretenimiento

> **Artefacto Vivo (Perpetuo / Zero-Touch):** Este documento representa la arquitectura técnica vigente del sistema bajo la **Arquitectura VE-CORE (Victor Engineer Core)** (capacidades `orchestration-planning` y `vsa-contracts`). No lleva versión volátil en el frontmatter. Queda prohibido usar bloques de diagrama Mermaid.

## 🏗️ Tech Stack Oficial

- **Stack Pack Activo:** `stack-enterprise`
- **Lenguaje & Runtimes:** TypeScript 5.8+ sobre **Bun 1.4+** (ejecución de alta velocidad y runner nativo `bun test`).
- **Framework Web & RPC:** **Hono v4+** con exportación de `AppType` para RPC tipado de extremo a extremo hacia el frontend.
- **Persistencia Local-First:** **SQLite 3** embebido (`file:./data/entertainment.db`) con **Prisma ORM** (cero dependencias de PostgreSQL, transacciones ACID locales en modo WAL y latencia `< 1ms`).
- **Frontend Showcase Web:** **Next.js 16 (App Router + Turbopack)**, React 19, Tailwind CSS v4, Motion y Lucide React. Integra un **Dynamic Catch-All Reverse Proxy** en runtime (`apps/web/src/app/api/[...path]/route.ts`) para Server-Sent Events (SSE) y respuesta 502 resiliente con `fallback` rewrites en `next.config.mjs`.
- **Persistencia Externa & Headless CMS:** Notion Database API (`v2022-06-28`) con sondeo incremental por `last_edited_time` y reconciliación bidireccional.
- **Motor de IA & Metadatos:** Google Gemini (`@google/genai`, `gemini-2.5-flash`) junto a Steam Web API, TMDB v3 API, Wikipedia API y HowLongToBeat.
- **Despliegue & Contenedores:** Docker Compose + Dokploy con imágenes precompiladas en GHCR (`ghcr.io/victoreb13/...`), volumen persistente `./data` y pipeline de CI/CD en tags `v*`.

---

## 🏛️ Jerarquía de Código (Macro → Meso → Micro)

```
+---------------- [ TREE: CODEBASE TOPOLOGY ] -----------------+
|                                                              |
|  MODULAR MONOLITH (Nivel Macro: Despliegue Unificado)        |
|  ├── packages/database/   [Persistencia SQLite + Prisma]     |
|  ├── packages/server/     [Daemon API Core + Workers]        |
|  │   └── src/controllers/ (Nivel Meso: Slices por Dominio)   |
|  │       ├── games / movies / analytics / enrich             |
|  │       └── sync / settings / live / events / backup        |
|  └── apps/web/            [Next.js 16 Showcase UI]           |
|      └── src/components/  (Nivel Micro: Componentes <300 LoC)|
|          ├── brand / catalog / detail / analytics / layout   |
|          └── ui (primitivos reutilizables)                   |
|                                                              |
|  Presupuesto LoC: General <500 LoC | Slices/Vistas <300 LoC  |
|                                                              |
+--------------------------------------------------------------+
```

1. **Nivel Macro (Monolito Modular):** Tres paquetes cohesivos en workspace Bun (`@repo/database`, `@repo/server`, `@repo/web`) sin sobrecoste de red entre microservicios.
2. **Nivel Meso (Vertical Slice Architecture - VSA):** Casos de uso encapsulados por dominio (`games`, `movies`, `analytics`, `sync`, `enrich`, `backup`, `settings`, `live`) con contratos formales en `api_spec.md` y pruebas unitarias co-localizadas/por dominio.
3. **Nivel Micro (Micro-MVC `< 300 LoC`):** Separación estricta entre controladores/rutas HTTP (`*.controller.ts`), validadores Zod, servicios puros (`*.service.ts`) y componentes de vista React atómicos (`< 300 LoC`).

---

## 📐 Diagrama de Arquitectura Interactivo (Archify)

El diagrama de componentes, fronteras y flujo de datos se mantiene como archivo HTML interactivo autónomo con SVG vectorial validado por **Archify**:

🔗 **Ver Diagrama:** [[PRJ_Notion_Rastreador_de_Entretenimiento_architecture_diagram.html|Abrir Diagrama de Arquitectura Interactivo (HTML)]]

*(Archivo en disco: `artifacts/architecture/architecture_diagram.html` | Fuente JSON: `artifacts/architecture/src/architecture_diagram.json`)*

---

## 📚 Especificaciones Técnicas y Contratos Relacionados

- **Contrato de Datos y API:** [[PRJ_Notion_Rastreador_de_Entretenimiento_api_spec|Especificación de API y Modelos SQLite]]
- **Abstracciones del Sistema y Código:** [[PRJ_Notion_Rastreador_de_Entretenimiento_abstractions|Abstracciones y Data Seams]]
- **Sistema de Diseño y Tokens:** [[PRJ_Notion_Rastreador_de_Entretenimiento_design_system|Sistema de Diseño y Tokens UI/UX]]
