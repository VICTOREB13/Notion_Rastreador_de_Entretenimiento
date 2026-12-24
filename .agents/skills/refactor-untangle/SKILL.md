---
name: refactor-untangle
description: >-
  Use this skill to refactor and untangle codebases in one pass: eliminate hidden links, needless links,
  surplus code, and isolated special cases while strictly enforcing Vertical Slice Architecture (VSA),
  micro-MVC, SDD contract parity (api_spec.md / api/<domain>.md when applicable, architecture.md), and <300 LoC per file.
auto_load_skills:
  - vsa-contracts
  - improve-codebase-architecture
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Refactoring & Codebase Untangling (refactor-untangle)

Capacidad metodológica de refactorización integral, desacoplamiento y erradicación de deuda técnica en un solo paso, preservando la jerarquía Monolito Modular + Vertical Slice Architecture (VSA) + Micro-MVC y la paridad estricta de contratos SDD/TDD.

## Reglas de Oro y Directivas Operativas
1. **Detección y Eliminación de Vínculos Ocultos (Hidden Links):** Identificar piezas que cambian juntas sin evidencia explícita: copias de lógica o valores, lectura cruzada de estados/archivos globales y convenciones no documentadas. Extraerlas hacia fronteras explícitas en `architecture.md` o co-localizarlas en su slice vertical.
2. **Desacoplamiento de Vínculos Innecesarios (Needless Links):** Romper acoplamientos laterales entre slices verticales (`features/[sliceA]/` -> `features/[sliceB]/`). El código estable jamás debe importar dependencias volátiles internas de otro slice. Centralizar contratos y tipado compartido en interfaces explícitas (`api_spec.md` o `api/<dominio>.md` si es HTTP/RPC, `architecture.md`).
3. **Poda de Excedentes y Código Muerto (Surplus Code Pruning):** Eliminar wrappers redundantes (pass-through wrappers), capas vacías, puntos de extensión especulativos para casos que nunca varían (principio YAGNI) y código muerto o inalcanzable.
4. **Erradicación de Casos Especiales (Special Cases Eradication):** Remplazar condicionales `if` para valores únicos, switches ad-hoc, parámetros específicos de un único caller y sleeps/reintentos por abstracciones polimórficas unificadas o interfaces de dominio documentadas.
5. **Alineación con Arquitectura VE-CORE & Presupuesto LoC (< 300 LoC):** Todo slice debe respetar la estructura micro-MVC (`.view`, `.route`, `.schema`, `.test`). Ningún archivo de slice o vista puede exceder 300 líneas de código; modularizar componentes secundarios si es necesario. Límite global < 500 LoC.
6. **Paridad Estricta con Contratos SDD & TDD (Zero-Regression):** Antes y después de cualquier refactor, validar paridad contractual con `bun run lint:contracts` y ejecutar la suite nativa co-localizada (`bun test`, `flutter test`) verificando 100% de tests en verde sin regresiones funcionales.
7. **Directiva Anti-Slop y Saneamiento de Comentarios/Tests:** Eliminar comentarios redundantes que solo parafrasean el código y tests frágiles acoplados a detalles de implementación. Preservar comentarios de contexto externo y tests orientados a comportamiento real.

## Flujo de Trabajo en 4 Fases

### Fase 1: Diagnóstico y Registro de Decisiones (Decision Log)
Antes de modificar código, auditar el codebase identificando problemas agrupados en:
- **Hidden links:** Lógica duplicada o convenciones implícitas que fuerzan cambios sincronizados no evidentes.
- **Needless links:** Inversión de dependencias rota, módulos que importan detalles más volátiles que ellos mismos.
- **Surplus:** Wrappers pasantes, generalidad prematura o código inactivo.
- **Special cases:** Parches para callers únicos, excepciones silenciadas o reintentos artificiales.

Construir un registro de decisiones estructurado asociando cada solución a los problemas que resuelve de raíz.

### Fase 2: Rediseño desde Primeros Principios
- Formular la solución estructural unificada que elimine múltiples problemas y casos especiales a la vez.
- Regla cardinal: **Las piezas que cambian juntas se co-localizan juntas en `features/[slice]/`; las piezas que no, permanecen desacopladas; y todo depende de interfaces estables.**
- Si el refactor afecta contratos externos o fronteras de módulos, actualizar `api_spec.md` (o `api/<dominio>.md`, si hay API) y `architecture.md`.

### Fase 3: Ejecución Guiada por TDD & VSA
- Implementar la refactorización paso a paso manteniendo la suite de pruebas co-localizada en verde (`bun test` < 500 ms).
- Respetar el límite de 300 LoC por archivo extrayendo submódulos atómicos si es necesario.
- Validar paridad con `bun run lint:contracts` ante cualquier cambio de rutas o contratos.

### Fase 4: Limpieza y Verificación de Cierre
- Purgar comentarios que restatan la implementación y pruebas frágiles que solo verifican mocks de implementación interna.
- Verificar ausencia de regresiones y conformidad completa con el Quality Gate.
