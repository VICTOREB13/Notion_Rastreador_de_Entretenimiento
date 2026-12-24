---
name: stack-rust
description: >-
  Use this stack pack for pure Native Desktop (Windows/macOS without WebView) and critical high-throughput Rust backends:
  GPUI + longbridge/gpui-kit (120 fps GPU), Native Shell (longbridge/nsh), Laravel Rust (Beta), Axum + Tokio,
  Serde (serde + serde_json), SQLx, Reqwest, Clap + Tracing, SQLite WAL local and PostgreSQL server.
auto_load_skills:
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Stack Pack Rust (stack-rust)

Pilar tecnológico para **Escritorio Nativo puro (sin WebView)** en Windows/macOS y **backends críticos de máximo throughput**, latencia p99 exigente o seguridad de memoria sin *garbage collector*.

## Herramientas Canónicas & Catálogo Curado

> **Política Dinámica de Versiones (Obligatoria):** Sin versiones fijas. Antes de generar código o instalar dependencias, consultar SIEMPRE la última versión estable y API vigente vía `context7` MCP (`resolve-library-id` + `query-docs`) o el registro nativo (`cargo` / `crates.io`); NUNCA asumir ni fijar versiones desde memoria.

- **Escritorio Nativo (Windows / macOS / Linux):**
  - **GPUI + `longbridge/gpui-kit`:** UI declarativa acelerada por GPU a 120 fps (DirectX 11, Metal, Vulkan/wgpu) sin Virtual DOM.
  - **Native Shell (`longbridge/nsh`):** Controles nativos reales del SO (Win32 + Direct2D, AppKit, GTK 4), target GPUI o híbrido TSX + Tailwind en sandbox QuickJS con tipos Rust.
- **Backend Crítico & Concurrencia:**
  - **Laravel Rust (Beta):** Fullstack sobre Axum + Tokio (modelos tipados, colas, workflows durables e **Inertia + React/TS** con *live props*).
  - **Axum + Tokio:** Servicios HTTP/WebSocket async de baja latencia sin ORM completo.
  - **Serde (`serde` + `serde_json`):** Serialización universal tipada (JSON, TOML, YAML).
  - **SQLx (`sqlx`):** Consultas SQL contra PostgreSQL o SQLite verificadas contra el esquema en compilación.
  - **Reqwest** (cliente HTTP async) y **Clap + Tracing** (CLIs y observabilidad estructurada).
- **Persistencia:** **PostgreSQL** en servidor y **SQLite (modo WAL)** en escritorio local. *(Nota experimental: `Turso` `tursodatabase/turso` Beta solo en pilotos Rust que requieran `io_uring` / `BEGIN CONCURRENT`, no para producción crítica).*

## Reglas de Oro y Directivas Operativas
1. **Consulta Mandatoria de Última Versión (`context7` MCP / `cargo`):** Antes de generar código o instalar crates (`gpui`, `nsh`, `axum`, `tokio`, `sqlx`), invocar `resolve-library-id` + `query-docs` (o el registro nativo `cargo` / `crates.io`) para confirmar la última versión estable y API vigente; prohibido asumir o fijar versiones desde memoria.
2. **Disciplina de `Cargo.lock`:** **GPUI**, **`nsh`** y **Laravel Rust** evolucionan activamente; mantener el *lockfile* `Cargo.lock` para builds reproducibles y revisar *changelogs* antes de actualizar.
3. **Límites LoC & VSA:** Máximo 300 LoC por slice/vista y 500 LoC por archivo; prohibido añadir crates fuera del catálogo sin aprobación.
4. **Criterio de Coste de Build:** Reservar Rust para escritorio nativo y backends de alto rendimiento; preferir Go (`stack-go`) para daemons o MCPs simples de compilación rápida.
5. **Fronteras del Ecosistema (No Reinventar):** Delegar renderizado HTML/CSS-to-image/PDF con **Chromium + Sharp** (vía `playwright` MCP) a **Bun/TS (`stack-enterprise`)**.

## Comandos Operativos del Stack
- `cargo test`: Ejecutar suite de pruebas unitarias y de integración.
- `cargo clippy -- -D warnings`: Linter estricto de Rust.
- `cargo check` / `cargo build --release`: Verificación rápida y binario optimizado.
