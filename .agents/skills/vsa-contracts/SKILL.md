---
name: vsa-contracts
description: >-
  Use this skill to design and implement features using Vertical Slice Architecture (VSA),
  micro-MVC internal structure, strict SDD contract parity with api_spec.md (or partitioned api/<domain>.md, when API exists),
  and co-located TDD unit suites (<300 LoC per file).
auto_load_skills:
  - improve-codebase-architecture
  - sqlite-local-first-flutter
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Vertical Slice Architecture & SDD/TDD Contracts (vsa-contracts)

Capacidad metodológica de desarrollo por rebanadas verticales (VSA) con micro-MVC interno y paridad estricta de contratos.

## Reglas de Oro y Directivas Operativas
1. **Vertical Slice Architecture (VSA):** Cada funcionalidad se encapsula de extremo a extremo en `features/[slice]/` (o `src/features/[slice]/`). Cero dependencias circulares o acoplamiento lateral entre slices.
2. **Micro-MVC Interno:** Dentro de cada slice se co-localizan la vista (`.view`), controlador/ruta (`.route` o `.controller`), esquema/modelo (`.schema` o `.model`) y suite de pruebas (`.test`).
3. **Límite Estricto de Líneas (< 300 LoC):** Ningún archivo de slice o vista puede exceder 300 líneas de código. Si crece, extraer componentes atómicos o utilidades puras. Límite global de archivo < 500 LoC.
4. **SDD Contract Drift Guard (si hay API HTTP/RPC):** Todos los endpoints públicos deben reflejarse en `artifacts/architecture/api_spec.md` (o en `artifacts/architecture/api/<dominio>.md` en modo particionado) y validar paridad con `bun run lint:contracts`. Fronteras internas en `architecture.md`.
5. **TDD Co-localizado (Fase Red -> Green -> Refactor):** Escribir primero las pruebas unitarias co-localizadas en el slice. Ejecutar runner nativo (`bun test`, `flutter test`, `pytest`) garantizando ejecución < 500 ms.
6. **Cero N+1 Queries & Observabilidad:** Evitar consultas iterativas a base de datos. Usar batch loading, `include` relacional o joins explícitos.
7. **Directiva Anti-Slop en Vistas:** Títulos ≤ 5 palabras, descripciones ≤ 1 línea, botones de 1-2 palabras de acción directa. Cero lenguaje pomposo o marketing de IA.
