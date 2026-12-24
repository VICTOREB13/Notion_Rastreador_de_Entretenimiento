---
name: stack-enterprise
description: >-
  Use this stack pack for Frontend Web, Tooling/Automation, JS/Chromium-dependent services, and secondary/puntual TS backend support:
  React, Inertia.js (@inertiajs/react), Next.js, TanStack Start, Bun (--smol, bun check/lint/fmt/test), Vite (Rolldown), Tailwind CSS,
  Shadcn UI, Animate UI, Kinetics (0 KB), sharp, Playwright, TanStack AI, Better Auth, PortableJS, x18n, and punctual Hono/Prisma/Reylo.
auto_load_skills:
  - vercel-react-best-practices
  - modern-web-guidance
  - ui-ux-pro-max
  - artifact-standards
permissions:
  browser: true
  terminal: true
  file_system: read_write
---

# Stack Pack Enterprise (stack-enterprise)

Pilar tecnológico **Native-First** para Frontend Web, Tooling/Automatización en **Bun**, y servicios dependientes de JS/Chromium/Sharp. *Nota:* Nuevos backends web generales van en Go (`stack-go`) o Rust (`stack-rust`); `hono`, `prisma` y `reylo` quedan como **Secundario / Puntual en TS** solo para utilidades Bun o proyectos TS existentes.

## Herramientas Canónicas del Stack
- **Runtime & Tooling:** **Bun** (`bun run --smol`, `bun check`, `bun lint`, `bun fmt`, `bun test`) y **Vite** (Rolldown, únicamente como dev/build cuando el framework lo exige: `@inertiajs/react`, `@tanstack/react-start`).
- **Frontend Web:** **React** con **`@inertiajs/react`** (sobre Laravel Go/Rust), **Next.js** (`next`, portales SEO/SSR) o **`@tanstack/react-start`**.
- **UI & Micro-interacciones por Defecto:** **Tailwind CSS**, **Shadcn UI** (`@radix-ui/react-*`), **`animate-ui`** (`@animate-ui/cli`, primitivos animados por defecto para Shadcn/Radix/Base UI), **`kinetics`** (`kinetics.colorion.co`, **0 KB** CSS+React por defecto).
- **Sync, Auth & Resiliencia TS (según caso):** `@tanstack/react-query` (si no hay Inertia), `better-auth` (auth en TS), `@portable/*` (`timers`, `queue`, `webhooks`), `zod`, `x18n` (`@x18n/cli`).
- **Servicios JS-Dependientes:** `sharp` (`<=250 KB` WebP), `playwright` (Chromium HTML/CSS a imagen/PDF y E2E), `@tanstack/ai`.
- **Secundario / Puntual en TS (Legacy/Utilidades):** `hono` (solo utilidades TS puntuales), `prisma` + `reylo` (solo scripts/proyectos TS existentes sobre PostgreSQL).

---

## Catálogo Curado de Librerías Aprobadas

> **Política Dinámica de Versiones (Obligatoria):** Sin versiones fijas. Antes de generar código o instalar dependencias, consultar SIEMPRE la última versión estable y API vigente vía `context7` MCP (`resolve-library-id` + `query-docs`) o el registro nativo (`bun`); NUNCA asumir ni fijar versiones desde memoria.

### A. Core Obligatorio (Base por Defecto)
- **Núcleo Web & Estilos:** `react`, `react-dom`, `@inertiajs/react` / `next` / `@tanstack/react-start`, `typescript` (`strict: true`), `tailwindcss`, `next-themes`, `clsx`, `tailwind-merge`, `class-variance-authority`.
- **Primitivos, UI & Micro-interacciones:** `@radix-ui/react-*` (Shadcn UI), **`animate-ui`** (`@animate-ui/cli`), **`kinetics`** (0 KB CSS+React), `lucide-react`.
- **Contratos, i18n & Tooling:** `zod` (`.strict()`), `@x18n/cli` (`x18n check` / MCP), `bun` (`--smol`, `bun check`, `bun lint`, `bun fmt`, `bun test`), `vite` (Rolldown cuando el framework lo exige).

### B. Sync, Auth & Resiliencia TS (Según Caso)
- `@tanstack/react-query`: Caché remoto React cuando no se usa Inertia.
- `better-auth`: Auth/RBAC/Passkeys cuando la lógica vive en TS.
- `@portable/timers`, `@portable/queue`, `@portable/webhooks`: Backoff, colas y HMAC en scripts Bun.
- `hono`, `prisma`, `reylo`: **Secundario / Puntual en TS** únicamente si un proyecto o utilidad TS existente los declara explícitamente.

### C. Multimedia, IA & Especializados (Bajo Demanda)
- **Multimedia & Browser:** `sharp` (compresión WebP `<=250 KB`), `playwright` (render HTML/CSS-to-image/PDF y auditoría DOM <800), `@tanstack/ai` (agentes/LLM en TS).
- **UI Especializada, Mapas & Data:** **`kokonut-ui`** (SOLO open-source `@kokonutui/*` para UI de chat/agentes IA), **`mapcn`** (`mapcn.dev` sobre MapLibre GL, mapas por defecto), `chart.js` + `react-chartjs-2`, `three` + `@react-three/fiber`/`@react-three/drei`, `@tanstack/react-table`, `mdxcn`, **`amicro`** (estrictamente para showcases 3D o *card spreads* puntuales; NO para micro-interacciones cotidianas).
- **Piloto / Radar (solo referencia, no default):** `MotionScript (mos)` (video TSX en Go, no reemplaza Chromium+Sharp), `UI SDK (vercel-labs/ui)` (primitivos headless solo si Shadcn+Animate UI no los cubren).

---

## Reglas de Oro y Directivas Operativas
1. **Consulta Mandatoria de Última Versión (`context7` MCP / `bun`):** Antes de generar código o instalar paquetes, invocar `resolve-library-id` + `query-docs` (o el registro nativo `bun`) para confirmar la última versión estable y API vigente; prohibido asumir o fijar versiones desde memoria.
2. **Guardarraíl Anti-Bloat & Native-First:** Prohibido instalar paquetes fuera del catálogo o iniciar nuevos backends web generales en TS (usar `stack-go` o `stack-rust`).
3. **Límites LoC & VSA:** Máximo 500 LoC por archivo; <300 LoC en slices VSA y vistas UI.
4. **UI por Defecto vs. Especializada:** Usar Shadcn + `animate-ui` + `kinetics` (0 KB) por defecto; reservar `kokonut-ui` (open-source) para UI de agentes IA y `amicro` solo para showcases 3D/*card spreads*.
5. **Validación Estricta de Entradas:** Validar formularios, env, payloads Bun y rutas puntuales Hono con Zod `.strict()` rechazando campos extra con 400.
6. **Presupuesto Multimedia & DOM:** Comprimir WebP con `sharp` (`<=250 KB`), auditar DOM con `playwright` (<800 óptimo, 800–1399 advertencia, ≥1400 fatal) y cero N+1 en consultas TS puntuales (`prisma`/`reylo`).
7. **Seguridad & Errores en Producción:** Sanitizar entradas perimetralmente y suprimir stack traces/errores crudos en respuestas 500 (log estructurado ODD + `correlationId`).

## Comandos Operativos del Stack
- `bun check` / `bun test`: Chequeo estricto de tipos multi-hilo y suite unitaria (<500ms).
- `bun lint` / `bun fmt --check`: Linting estático y verificación de formato nativos en Bun.
- `bunx @x18n/cli check`: Auditoría tipada de traducciones.
