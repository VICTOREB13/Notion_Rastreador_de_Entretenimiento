# Esqueletos Canónicos de Living Docs (VE-CORE)

Plantillas mínimas para garantizar consistencia visual y estructural entre proyectos en GitHub, Obsidian y Quartz. El validador (`bun run test:artifacts`) exige estas secciones `##` según el campo `tipo` del frontmatter.

## 1. `overview` (`artifacts/project_overview.md`)
```markdown
---
title: Nombre del Proyecto
tipo: overview
estado: activo
fecha: YYYY-MM-DD
tags: [overview, dominio, stack]
---
# Nombre del Proyecto
Resumen de una frase.
## Alcance
- Capacidades clave y límites del release actual.
## Índice
- [Arquitectura](./architecture/architecture.md)
- [Changelog](./CHANGELOG.md)
```

## 2. `arquitectura` (`artifacts/architecture/architecture.md`)
```markdown
---
title: Arquitectura del Sistema
tipo: arquitectura
stack_pack: stack-enterprise
estado: activo
fecha: YYYY-MM-DD
tags: [arquitectura, vsa, stack]
---
# Arquitectura del Sistema
## Topología
Diagrama `mermaid` y organización de módulos/slices.
## Fronteras y ADRs
- Contratos por módulo y decisiones técnicas clave.
```

## 3. `changelog` (`artifacts/CHANGELOG.md` y archivo histórico `CHANGELOG_v<N>.md`)
```markdown
---
title: Changelog
tipo: changelog
estado: activo
fecha: YYYY-MM-DD
tags: [changelog, releases, trazabilidad]
---
# Changelog
## [Unreleased]
- Cambios pendientes de release.
## [0.1.0] - YYYY-MM-DD
### Added / Changed / Fixed
```
> Al saltar de versión mayor (`1 -> 2`), archiva la serie previa en `artifacts/CHANGELOG_v1.md` y deja `artifacts/CHANGELOG.md` solo con la serie activa.

## 4. `api_spec` (`artifacts/architecture/api_spec.md` — solo si hay API)

**Modo compacto (<10–15 endpoints):**
```markdown
---
title: Especificación de API
tipo: api_spec
estado: activo
fecha: YYYY-MM-DD
tags: [api_spec, contratos]
---
# Especificación de API
## Modelos
- Entidades y DTOs públicos.
## Endpoints
- **GET /api/recurso** — parámetros, respuesta `200` y errores.
```

**Modo particionado por dominio (>10–15 endpoints):** `api_spec.md` actúa como **índice** (`## Índice` / `## Dominios`) enlazando archivos `./api/<dominio>.md` (cada dominio con `## Modelos` + `## Endpoints`; `lint_contracts.ts` y `sync-docs.yml` los procesan automáticamente).

## 5. `design_system` (`artifacts/architecture/design_system.md` — solo si hay UI)
```markdown
---
title: Sistema de Diseño
tipo: design_system
estado: activo
fecha: YYYY-MM-DD
tags: [design_system, ui]
---
# Sistema de Diseño
## Tokens
- Paleta, tipografía y espaciado.
## Componentes
- Presupuesto DOM (<800 nodos) y reglas de interacción.
```
