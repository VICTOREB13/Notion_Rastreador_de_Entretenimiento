---
title: Registro de Cambios Histórico v1
tipo: changelog
estado: archivado
fecha: 2026-10-25
tags: [proyecto, changelog, historico, entretenimiento, semver]
---

# Registro de Cambios Histórico (Serie v1)

Corte histórico sellado de la serie `v1.x`. Los cambios activos de la serie `v2.x` se encuentran en [Changelog](./CHANGELOG.md).

---

## [1.0.0] - 2026-10-25 (Migración Integral a Arquitectura Base SDLC Git-Native)

### Added & Modularized
- **Normalización Inicial de Documentación Viva del Proyecto:**
  - Creación de `artifacts/project_overview.md` como fuente única de negocio (`v1.0.0`).
  - Creación de `artifacts/architecture/architecture.md` consolidando el stack inicial (Python, Requests, Notion REST API, Steam API, TMDB API y GitHub Actions).
  - Documentación inicial de contratos de código y abstracciones para las funciones de sanitización (`limpiar_nombre`), comparación heurística (`similar`), extracción y flujos de datos.
  - Creación de `artifacts/architecture/api_spec.md` detallando los esquemas de bases de datos de Notion (`DB_ID_GAMES`, `DB_ID_MOVIES`) y los endpoints consumidos de Steam, TMDB y Wikipedia.
  - Creación de `artifacts/architecture/design_system.md` definiendo los tokens semánticos iniciales (Obsidian Zinc `#09090B`, Steam Cyan `#66C0F4`, TMDB Teal `#01B4E4`, Crimson `#EF4444`), tipografías (`Satoshi`, `Outfit`, `Inter`), tarjetas Bento y presupuesto DOM (`< 800` recomendado, `< 1400` límite fatal).
  - Registro de la topología inicial de red y componentes externos.

### Refactored & Enhanced
- **Estandarización de Metadatos y Propiedades Planas:**
  - Normalización de frontmatter YAML a formato plano compatible con Obsidian Properties y Quartz.

### Quality Gate & DevOps
- **Auditoría Inicial de Calidad:**
  - Evaluación inicial de la pirámide de pruebas de 3 niveles.
  - Hallazgo inicial: deficiencias tanto de código como de configuración de arnés por la ausencia de pruebas unitarias co-localizadas en los scripts Python legados.
  - Veredicto inicial: `FAIL` como mecanismo de protección hasta incorporar la cobertura TDD en la siguiente evolución arquitectónica.
- **Planificación Inicial:**
  - Definición del plan de adopción YAGNI y desglose inicial de tareas atómicas.
  - Preservación íntegra de `release.yml` en el repositorio, omitiendo ejecuciones prematuras de release.
