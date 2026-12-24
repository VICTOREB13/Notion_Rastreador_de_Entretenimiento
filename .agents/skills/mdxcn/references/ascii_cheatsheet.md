# mdxcn Fenced ASCII Diagrams Cheatsheet

Guía sintáctica autoritativa para diagramas enmarcados Fenced ASCII sin dependencias de runtime ni JavaScript. Compatible con GitHub READMEs, Living Docs (`artifacts/`) y PR comments.

---

## 1. Convenciones Estructurales y Glifos

- **Borde superior e inferior:** Esquinas `+`, líneas discontinuas `-` y título centrado `[ TITLE ]`.
- **Bordes laterales:** `|` con relleno de espacios alineados.
- **Glifos canónicos:**
  - Nodos de estado: `●` (activo/ejecutado), `○` (pendiente/próximo), `◌` (en progreso).
  - Jerarquía y árboles: `├──`, `└──`, `│`.
  - Flechas de flujo: `→`, `←`, `↑`, `↓`, `▲`, `▼`.
  - Bloques de densidad / métricas: `█` (óptimo/arriba), `▒` (degradado/medio), `·` (inactivo/abajo).

---

## 2. Diagramas de Arquitectura y Topología

### Topología de Capas (Macro / Meso / Micro)
```
+---------------------- [ SYSTEM TOPOLOGY ] ----------------------+
|                                                                 |
|  [ CLIENT BROWSER / MOBILE ]                                    |
|          │  HTTP / JSON (REST + Hono RPC)                       |
|          ▼                                                      |
|  ┌───────────────────────────────────────────────────────────┐  |
|  │ MODULAR MONOLITH (Bun Runtime)                            │  |
|  │  ├── [ features/auth ]      (Micro-MVC Slice)             │  |
|  │  ├── [ features/resource ]  (Micro-MVC Slice)             │  |
|  │  └── [ features/billing ]   (Micro-MVC Slice)             │  |
|  └─────────────────────────────┬─────────────────────────────┘  |
|                                │ Connection Pool (Prisma ORM)   |
|                                ▼                                |
|  [ POSTGRESQL / REYLO DATABASE ]                                |
|                                                                 |
+-----------------------------------------------------------------+
```

### Límites de Vertical Slice Architecture (VSA)
```
+--------------------- [ SLICE ENCAPSULATION ] -------------------+
|                                                                 |
|  features/resource/                                             |
|  ├── resource.schema.ts  ── [ Boundary & Zod Validation ]       |
|  ├── resource.service.ts ── [ Pure Domain Logic & Invariants ]  |
|  ├── resource.route.ts   ── [ Micro-Controller (Hono RPC) ]     |
|  └── resource.test.ts    ── [ Canonical Slice Triad Suite ]     |
|                                                                 |
|  * Regla cardinal: Cero acoplamiento lateral entre slices *     |
|                                                                 |
+-----------------------------------------------------------------+
```

---

## 3. Secuencia y Pipeline de Ejecución

### Flujo de Autenticación y Autorización
```
+--------------------- [ AUTH PIPELINE FLOW ] --------------------+
|                                                                 |
|  Client Request                                                 |
|     │                                                           |
|     ▼                                                           |
|  ●  01  Verify Bearer JWT Token  — extracts claims & signature  |
|     │                                                           |
|     ▼                                                           |
|  ●  02  Tenant Isolation Check   — asserts organization schema  |
|     │                                                           |
|     ▼                                                           |
|  ●  03  Rate Limit Guard         — Redis bucket check (<100 req)|
|     │                                                           |
|     ▼                                                           |
|  ○  04  Dispatch Slice Controller                               |
|                                                                 |
+-----------------------------------------------------------------+
```

---

## 4. Árboles de Decisión y Jerarquías (Tree)

### Estructura de Decisión ADR
```
+---------------------- [ ADR SELECTION TREE ] -------------------+
|                                                                 |
|  DATA PERSISTENCE STRATEGY                                      |
|  ├── [x] PostgreSQL (Relational Core)                           |
|  │    ├── Strong ACID transactions guaranteed                   |
|  │    └── Multi-tenant composite primary keys                   |
|  ├── [ ] DynamoDB (NoSQL Alternative — Discarded)               |
|  │    └── High complexity in secondary index querying           |
|  └── [x] SQLite WAL Mode (Local-First Mobile Core)              |
|       └── Zero network latency for local user mutations         |
|                                                                 |
+-----------------------------------------------------------------+
```

---

## 5. Matrices Comparativas y Benchmarks (Table / Compare)

### Comparativa de Frameworks
```
+-------------------- [ ENGINE BENCHMARK ] -----------------------+
|                                                                 |
|  Engine       Latency (p95)    Memory (RSS)    Cold Start       |
|  ─────────────────────────────────────────────────────────────  |
|  Bun                0.8 ms          34 MB         < 10 ms       |
|  Node.js            2.4 ms          78 MB           45 ms       |
|  Deno               1.3 ms          52 MB           25 ms       |
|  ─────────────────────────────────────────────────────────────  |
|  Total Gain:  3x Throughput    -56% RAM        Zero Bloat       |
|                                                                 |
+-----------------------------------------------------------------+
```

---

## 6. Línea Temporal e Incidentes (Timeline)

### Postmortem de Producción
```
+---------------------- [ POSTMORTEM TIMELINE ] ------------------+
|                                                                 |
|  ●  14:02  p95 latency exceeded 800ms threshold                 |
|  │                                                              |
|  ●  14:06  Automated alert dispatched to On-Call engineer       |
|  │                                                              |
|  ●  14:11  Rolled back canary feature flag for query cache      |
|  │                                                              |
|  ○  14:25  System p95 metrics stabilized to 45ms                |
|  │                                                              |
|  ○  15:00  Root cause audit documented in PR & Walk             |
|                                                                 |
+-----------------------------------------------------------------+
```

---

## 7. Diffs de Refactorización y Progreso (Diff & Meter)

### Refactorización de Capas
```
+--------------------- [ CODE REFACTOR DIFF ] --------------------+
|                                                                 |
|  - import { GlobalUserRepo } from "@/shared/db/users";          |
|  - const user = await GlobalUserRepo.find(ctx.req.param("id")); |
|  + import { getResourceById } from "./resource.service";        |
|  + const resource = await getResourceById(validatedId);         |
|                                                                 |
|  Files untangled: 3 modules decoupled, zero lateral links       |
|                                                                 |
+-----------------------------------------------------------------+
```

### Barra de Progreso de Migración (Meter)
```
+------------------- [ MIGRATION PROGRESS ] ----------------------+
|                                                                 |
|  Vertical Slices Refactored                                     |
|  [████████████████████████░░░░░░░░]  75% Completed              |
|                                                                 |
|  Status: 6 of 8 slices converted to Micro-MVC (<300 LoC)        |
|                                                                 |
+-----------------------------------------------------------------+
```

---

## 8. Estado y Disponibilidad (Uptime)

```
+---------------------- [ API SERVICE HEALTH ] -------------------+
|                                                                 |
|  █████████████████████████▒██████████████████████████           |
|  99.98% Uptime  (Last 30 Days)                                  |
|  █ Nominal   ▒ Degraded (<200ms)   · Outage                     |
|                                                                 |
+-----------------------------------------------------------------+
```
