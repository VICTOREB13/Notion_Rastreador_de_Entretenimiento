---
name: stack-go
description: >-
  Use this stack pack for Go backend, MCP servers, microservices, 24/7 daemons, and Laravel Go web fullstack:
  Go Puro (CGO_ENABLED=0), net/http + context, github.com/modelcontextprotocol/go-sdk,
  Laravel Go (Beta + Inertia), PostgreSQL (jackc/pgx/v5, sqlc), errgroup, log/slog, and static scratch/alpine builds.
auto_load_skills:
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Stack Pack Go (stack-go)

Pilar tecnológico primario para backends web rápidos, microservicios internos, servidores MCP y daemons 24/7 en **Go** (~10–18 MB binario estático, ~5–15 MiB RAM).

## Herramientas Canónicas & Catálogo Curado

> **Política Dinámica de Versiones (Obligatoria):** Sin versiones fijas. Antes de generar código o instalar dependencias, consultar SIEMPRE la última versión estable y API vigente vía `context7` MCP (`resolve-library-id` + `query-docs`) o el registro nativo (`go`); NUNCA asumir ni fijar versiones desde memoria.

- **Go Puro (`CGO_ENABLED=0`):**
  - `net/http` + `context` (stdlib): Servidores HTTP, proxies y daemons ligeros sin frameworks pesados.
  - `github.com/modelcontextprotocol/go-sdk`: Estándar oficial para servidores MCP sin navegador (SSE y Streamable HTTP).
  - `jackc/pgx/v5` (`pgxpool`): Driver PostgreSQL de alto rendimiento y pools de conexiones.
  - `sqlc`: SQL crudo con generación de código y tipos verificados en compilación.
  - `encoding/json`: Serialización por defecto (`goccy/go-json` solo si *profiling* demuestra cuello de botella).
  - `golang.org/x/sync/errgroup`: Concurrencia estructurada con cancelación por `context`.
  - `log/slog` (stdlib): Logging estructurado JSON hacia `stdout`/`stderr`.
- **Backend Web Fullstack:** **Laravel Go (Beta)** sobre `net/http` + goroutines (routing, modelos, validación, colas, workflows, auth e **Inertia + React/TS**). *Nota:* Evaluar madurez en pilotos antes de cargas críticas.
- **Persistencia & Empaquetado:** **PostgreSQL** por defecto en servidor; compilación estática `CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w"` sobre imagen `scratch` o `alpine` (`ca-certificates.crt`, `tzdata`).

## Reglas de Oro y Directivas Operativas
1. **Consulta Mandatoria de Última Versión (`context7` MCP / `go`):** Antes de generar código o instalar módulos (`go-sdk`, `pgx/v5`, `sqlc`, `Laravel Go`), invocar `resolve-library-id` + `query-docs` (o el registro nativo `go`) para confirmar la última versión estable y API vigente; prohibido asumir o fijar versiones desde memoria.
2. **Guardarraíl Anti-Bloat & Límites:** Prohibido añadir dependencias fuera del catálogo sin aprobación; mantener VSA (<300 LoC por slice, <500 LoC por archivo).
3. **Disciplina de Servidor & Graceful Shutdown:** Manejar `SIGTERM`/`SIGINT` con cancelación ordenada vía `context`; prohibido *polling* innecesario en disco mecánico.
4. **Cero Consultas N+1 & Tipado SQL:** Usar `pgxpool` + `sqlc` o modelos/joins explícitos en Laravel Go; suprimir errores internos crudos en respuestas HTTP 500 (log con `log/slog`).
5. **Fronteras del Ecosistema (No Reinventar):** Delegar renderizado HTML/CSS-to-image/PDF con **Chromium + Sharp** (vía `playwright` MCP) a **Bun/TS (`stack-enterprise`)** y UI de escritorio nativa a **Rust (`stack-rust`)**.

## Comandos Operativos del Stack
- `go test ./...`: Suite unitaria y de integración (<500ms).
- `go vet ./...`: Análisis estático oficial de Go.
- `CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o bin/app .`: Compilación estática mínima para `scratch`/`alpine`.
