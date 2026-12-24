---
tipo: documentacion
categoria: playbooks
estado: activo
fecha: 2026-12-13
autor: Victor Esparragoza
tags:
  - playbooks
  - tech-stack
  - arquitectura
  - native-first
  - go
  - rust
  - typescript
  - bun
  - flutter
  - postgresql
---

# Stacks Tecnológicos y Matriz de Decisión Macro (Native-First)

> *"Cero capas intermedias innecesarias: binarios compilados, renderizado nativo o directo por GPU, contratos tipados de punta a punta y la librería correcta para cada problema real."*

---

## 1. Pilares Tecnológicos (Native-First)

| Pilar | Stack Pack Canónico | Alcance | Regla Arquitectónica |
| :--- | :--- | :--- | :--- |
| **1. Backend, APIs & Infra (Go)** | `stack-go` ([SKILL.md](../skills/stack-go/SKILL.md)) | Microservicios, MCPs (`go-sdk`), daemons, web fullstack (`Laravel Go` Beta) | Go Puro (`CGO_ENABLED=0`, `net/http`, `pgx/v5`, `sqlc`, `slog`) + PostgreSQL |
| **2. Escritorio Nativo & Backend Crítico (Rust)** | `stack-rust` ([SKILL.md](../skills/stack-rust/SKILL.md)) | Escritorio Windows/macOS sin WebView y backends alto throughput | `GPUI + gpui-kit` / `Native Shell (nsh)`, `Laravel Rust` (Beta), `Axum + Tokio`, `SQLx` |
| **3. Frontend Web, Tooling & JS-Services** | `stack-enterprise` ([SKILL.md](../skills/stack-enterprise/SKILL.md)) | React + Inertia/Next.js/TanStack Start, Bun (`--smol`, `check/lint/fmt/test`), Vite (Rolldown) | Tailwind + Shadcn + `animate-ui` + `kinetics`; renderizado con `playwright` MCP + `sharp`; Hono/Prisma puntual |
| **4. Móvil (Android / iOS)** | `stack-mobile` ([SKILL.md](../skills/stack-mobile/SKILL.md)) | Apps móviles Local-First offline-deterministic | Flutter / Dart + `sqflite` WAL + `flutter_riverpod` + `dio` + `freezed` (<300 LoC) |
| **5. Legado (Solo Mantenimiento)** | N/A | Sistemas PHP / Laravel existentes en producción | Mantenimiento estable; **cero nuevos desarrollos (Greenfield) en PHP** |

---

## 2. Matriz de Decisión Macro: ¿Cuándo Usar Qué?

| Necesidad | Opción Predeterminada | Cuándo Usar / Omitir |
| :--- | :--- | :--- |
| **Nuevo Backend Web / API** | **Laravel Go** o **Laravel Rust** | Go por defecto (build rápido/simplicidad); Rust si p99/CPU/memoria sin GC lo exigen. |
| **MCP / Daemon 24/7 sin UI** | **Go Puro (`CGO_ENABLED=0`)** | Binarios estáticos ~10–18 MB (`go-sdk`, `errgroup`, `slog`) en `scratch`/`alpine`. |
| **Servicio JS/Browser** | **TypeScript + Bun (`--smol`)** | Obligatorio cuando dependa de **Chromium + Sharp** (renderizado vía `playwright` MCP) o `@tanstack/ai`. |
| **Escritorio (Win / macOS)** | **Rust (`GPUI` / `Native Shell nsh`)** | Renderizado GPU 120 fps (`gpui-kit`) o controles nativos SO (`nsh`). Cero WebView. |
| **Frontend Web** | **React + Inertia / Next.js** | Inertia sobre Laravel Go/Rust; Next.js para portales SEO/SSR; TanStack Start si es TS. |
| **UI & Micro-interacciones** | **Shadcn + `animate-ui` + `kinetics`** | Base web por defecto (0 KB en `kinetics`); `kokonut-ui` (OSS) para IA; `amicro` solo 3D showcases. |
| **Tooling & Formateo** | **Bun nativo + Vite (Rolldown)** | `bun check`, `bun lint`, `bun fmt` y `bun test` nativos; Vite solo como dev/build en Inertia/TanStack Start. |
| **Móvil (Android / iOS)** | **Flutter + SQLite WAL** | Persistencia inmediata (`sqflite`), `freezed`, `home_widget`, Gemini Vision, `x18n` `.arb`. |

### 2.1 Matriz de Bases de Datos

| Motor | Rol en el Stack | Cuándo Usarlo / Dictamen |
| :--- | :--- | :--- |
| **PostgreSQL** | Principal (Servidor) | Todo proyecto web/API en Go o Rust (`JSONB`, `pgvector`, colas `SKIP LOCKED`). |
| **SQLite (Modo WAL)** | Local embebida | Apps móviles Flutter (`sqflite`), escritorio Rust (`SQLx`) y servicios locales únicos. |
| **Turso (`tursodatabase/turso`)** | Experimental (Beta Rust) | Solo pilotos Rust con `io_uring` / `BEGIN CONCURRENT`; mantener SQLite WAL en producción. |
| **Redis / Valkey** | Caché / PubSub (Opcional) | Solo si Postgres (`SKIP LOCKED`) no basta para caché sub-milisegundo o *rate limiting*. |

---

> **Política Dinámica de Versiones:** Ningún Stack Pack fija versiones de frameworks, runtimes o librerías. En cada proyecto, el agente debe consultar siempre la última versión estable vía `context7` MCP (`resolve-library-id` + `query-docs`) o el gestor nativo (`bun`/`go`/`cargo`/`pub.dev`).

## 3. Referencias
- [Stack Pack Go](../skills/stack-go/SKILL.md) | [Stack Pack Rust](../skills/stack-rust/SKILL.md)
- [Stack Pack Enterprise](../skills/stack-enterprise/SKILL.md) | [Stack Pack Mobile](../skills/stack-mobile/SKILL.md)
- [Arquitectura de Agentes VE-CORE](DOC_Arquitectura_Agentes.md) | [Protocolo Operativo AGENTS.md](../../AGENTS.md)
