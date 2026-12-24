---
name: test-craft
description: >-
  Use this skill to design and implement robust, high-impact unit and contract tests using
  the Canonical Slice Triad (Boundary/Contract, Business Happy Path, Domain Invariants/Edge Cases),
  Mental Mutation testing, deep assertions, zero flakiness guarantees (<300 LoC, <500ms runner),
  and 3-tier pyramid governance.
auto_load_skills:
  - vsa-contracts
  - quality-gate
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Pruebas Unitarias de Alto Impacto & Anti-Flakiness (test-craft)

Capacidad metodológica para diseñar e implementar suites de pruebas unitarias y de contrato de alto impacto, garantizando la Tríada Canónica de Slice, la inversión de mutación mental, aserciones profundas, cero flakiness y estricta gobernanza en la pirámide de 3 niveles.

## Reglas de Oro y Directivas Operativas
1. **Tríada Canónica de Slice:** Toda rebanada en `features/[slice]/[slice].test.ts` debe implementar: 1. Boundary & Schema Contract, 2. Happy Path de Negocio, y 3. Domain Invariants & Edge Cases.
2. **Matriz Sistemática de Casos Límite:** Aplicar obligatoriamente `references/edge_cases_matrix.md` en la dimensión 3 (colecciones vacías `[]`/`""`/`{}`, límites numéricos `0`/negativos/`MAX_SAFE_INTEGER`, nulos/undefined, Unicode/inyección, payloads malformados y timeouts).
3. **Regla de la Mutación Mental:** Auditar que toda inversión relacional, eliminación de validaciones o retornos por defecto rompan la suite; prohibidas pruebas superficiales.
4. **Aserciones Profundas (Deep Assertions):** Prohibido `toBeDefined()` o `toBeTruthy()` sin validar estructura; validar códigos HTTP, esquemas tipados y campos exactos con `toEqual()` o `toMatchObject()`.
5. **Garantía Anti-Flakiness (Cero Flakiness):** Prohibido el uso de `sleep()`, `setTimeout()` o delays arbitrarios; resolver asincronía con promesas deterministas (`await`) y aislamiento total entre tests (`beforeEach`).
6. **Límites Estructurales (< 300 LoC & < 500 ms):** Máximo 300 LoC por archivo de test co-localizado y runner nativo (`bun test`, `flutter test`) en < 500 ms. Prohibidos mocks tautológicos.
7. **Gobernanza de la Pirámide:** Nivel 1 co-localizado pre-commit (<500ms), Nivel 2 smoke headless (2-4s), Nivel 3 Playwright MCP en Quality Gates. La skill `verify` consume esta evidencia para el Walk en vivo antes del PR.

## 1. Tríada Canónica de Slice (Detalle de Dimensiones)
- **1. Contrato de Esquema y Boundary (Esquema/Validación):** Valida la frontera de entrada del slice (DTO, query params, body parsing con Zod/TypeBox o serializers). Verifica rechazo explícito (`400 Bad Request`) ante payloads malformados, tipos incompatibles, strings vacíos o parámetros obligatorios faltantes.
- **2. Happy Path de Negocio (Flujo Principal):** Ejecuta el caso de uso central con datos válidos de principio a fin. Verifica respuesta exitosa (`200 OK` / `201 Created`), cómputo o mutación de estado correcta y aserciones profundas sobre la entidad resultante.
- **3. Invariantes de Dominio y Casos Límite (Edge Cases):** Prueba condiciones de frontera aplicando la matriz sistemática (`references/edge_cases_matrix.md`): colecciones vacías (`[]`, `""`, `{}`), límites numéricos (`0`, negativos, `MAX_SAFE_INTEGER`), nulos/undefined, Unicode/inyección, payloads malformados y timeouts de red. Asegura que las invariantes no se degraden bajo escenarios adversos.

## 2. Anti-Patrones Prohibidos
- ❌ **Timers Arbitrarios:** Uso de `sleep()`, `setTimeout()`, `delay()` o reintentos ciegos.
- ❌ **Suites Infladas:** Superar las 300 LoC por archivo de prueba de slice.
- ❌ **Tests Fantasma:** Pruebas vacías o sin aserciones (`it("debe procesar", () => {})`).
- ❌ **Aserciones Superficiales:** `expect(res).toBeDefined()` o `expect(data).not.toBeNull()` aislados sin comprobar estructura y valores.
- ❌ **Mocks Tautológicos:** Mocks reflejo que comprueban la configuración del mock en lugar de la lógica del sistema.

## 3. Referencias y Herramientas
- **Matriz Sistemática de Casos Límite (Edge Cases Matrix):** Consultar `references/edge_cases_matrix.md` para catálogo exhaustivo de vectores de frontera (inputs vacíos, límites numéricos, Unicode/inyección, payloads malformados, simulación de red/timeout).
- **Plantillas Canónicas:** Consultar `references/canonical_templates.md` para TypeScript/Bun y Flutter/Dart.
- **Checklist de Mutación y Deep Assertions:** Consultar `references/mutation_checklist.md`.
- **Matriz de Decisión de la Pirámide:** Consultar `references/pyramid_matrix.md`.
- **Auditor Automatizado de Suites:** Ejecutar `bun .agents/skills/test-craft/scripts/audit_test_suite.ts <ruta> --strict` para certificar cumplimiento estricto (sin `--strict`, las advertencias son no bloqueantes y el script puede salir con código `0`).
