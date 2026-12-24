# Matriz de Decisión de la Pirámide de Testing (3 Niveles)

Este documento define la gobernanza y asignación estricta de pruebas en la **Pirámide de Testing Escalonada de 3 Niveles** del sistema.

---

## 1. Matriz Comparativa de Niveles

| Dimensión | Nivel 1: Unitario & Contratos de Slice | Nivel 2: Smoke Tests Deterministas | Nivel 3: Auditoría ODD Agéntica |
| :--- | :--- | :--- | :--- |
| **Objetivo** | Validar la lógica atómica, esquemas y límites del slice vertical. | Validar la integridad de los flujos críticos de extremo a extremo sin interfaz gráfica. | Validar la experiencia visual, presupuesto DOM y ausencia de excepciones en runtime. |
| **Estructura** | Tríada Canónica: (1) Boundary, (2) Happy Path, (3) Invariantes. | Escenarios deterministas de negocio (Login -> Crear -> Consultar). | Auditoría agéntica, inspección de consola y presupuesto DOM (<800 óptimo, ≥1400 fatal). |
| **Herramienta** | Runner nativo (`bun test`, `flutter test`, `pytest`). | Scripts headless HTTP (`bun test` de integración, `curl` determinista). | Playwright MCP, Golden Tests de Flutter, Browser DevTools. |
| **Frecuencia** | Pre-commit (en cada iteración de desarrollo TDD). | Pre-Pull Request (antes de solicitar revisión o fusionar). | Quality Gate oficial (al emitir PR o preparar release). |
| **Presupuesto de Tiempo** | `< 500 ms` por suite de slice vertical. | `2 a 4 segundos` para toda la suite de smoke. | `30 a 90 segundos` por auditoría completa. |
| **Costo en Tokens** | **0 tokens** (ejecución 100% nativa local en máquina). | **0 tokens** (ejecución headless automatizada local). | Variable (consumo de inferencia del agente auditor). |
| **Ubicación Canónica** | Co-localizado: `features/[slice]/[slice].test.ts`. | Centralizado en `src/smoke/` o suite de integración del proyecto. | Evidencia adjunta en el Pull Request (`verify` + `score:skills`). |
| **Capacidad Asignada** | `vsa-contracts`, `test-craft`. | `test-craft`, `vsa-contracts`. | `quality-gate`. |

---

## 2. Árbol de Decisión: "¿Dónde Ubico Mi Prueba?"

```text
¿Qué estás probando?
  │
  ├─► ¿Es lógica interna de un caso de uso, validación de DTO o error de dominio?
  │     └─► NIVEL 1 (Co-localizado en features/[slice]/[slice].test.ts)
  │           - Runner: bun test / flutter test
  │           - Presupuesto: < 500ms
  │           - Límite LoC: < 300 líneas
  │
  ├─► ¿Es la integración de múltiples endpoints en un flujo nuclear (ej. Login + Checkout)?
  │     └─► NIVEL 2 (src/smoke/[flujo].smoke.ts)
  │           - Runner: bun test src/smoke/ (Headless)
  │           - Presupuesto: 2 a 4s
  │           - Cero mocks, base de datos de test efímera
  │
  └─► ¿Requiere validar renderizado visual, presupuestos DOM (<800 óptimo, ≥1400 fatal) o consola del navegador?
        └─► NIVEL 3 (Auditoría ODD vía Playwright MCP / Quality Gate)
              - Evidencia: Pull Request (`verify` + `score:skills`)
              - Activado por PR o pipeline de release
```

---

## 3. Matriz de Escalamiento por Tipo de Cambio (Trigger Matrix)

La profundidad y el alcance de las pruebas deben ser estrictamente proporcionales a la envergadura del cambio en Git, protegiendo el presupuesto de tokens y evitando trabajo redundante:

| Tipo de Cambio | Alcance Git | Niveles de Test Requeridos | Herramientas y Runner | Impacto y Tokens |
| :--- | :--- | :--- | :--- | :--- |
| **1. Micro-Fix / Tarea Atómica** (ej. bug de lógica, ajuste de tipado en slice) | Commit atómico en slice:<br>`fix(slice): ...`<br>`feat(slice): ...` | **NIVEL 1 EXCLUSIVO**<br>(Contratos de esquema + Tríada de slice)<br>❌ *Prohibido ejecutar Nivel 2 y 3* | • `bun check` (verificación de tipos)<br>• `bun test [slice]` (runner nativo)<br>• Presupuesto: `< 500 ms` | **0 tokens**<br>Ejecución instantánea pre-commit. |
| **2. Pull Request / Versión Minor** (ej. nueva feature VSA, fusión entre ramas) | Fusión a rama principal:<br>`develop` → `main`<br>(PR Gate / Quality Gate) | **NIVEL 1 COMPLETO + NIVEL 2**<br>(Suites unitarias + Smoke tests deterministas headless de flujos críticos) | • `bun run validate` (drift SDD + artifacts)<br>• `bun test` (todas las suites y smoke headless) | **0 tokens**<br>Validación headless determinista. |
| **3. Major Release / Upgrade Mayor** (ej. refactor VSA masivo, versión mayor `v1` → `v2`) | Tag oficial SemVer:<br>`release-pipeline`<br>`vX.Y.Z` oficial | **NIVEL 1 + NIVEL 2 + NIVEL 3 OBLIGATORIO**<br>(Auditoría agéntica ODD completa en navegador real antes del release) | • `playwright` MCP<br>• Presupuesto DOM `< 800` óptimo, `≥ 1400` fatal<br>• Cero errores en consola web<br>• Walk `PASS` y `score:skills >= 90` | **Variable**<br>Inspección agéntica profunda pre-release. |

---

## 4. Reglas de Gobernanza y Anti-Deriva

1. **Prohibición de Sobrecargar el Nivel 3:** Queda estrictamente prohibido usar pruebas E2E lentas o con agentes para verificar validaciones de formulario que pueden resolverse en Nivel 1 en 2 milisegundos.
2. **Independencia de Nivel 2:** Los smoke tests deben correr sin dependencias de red externa ni servicios de terceros no simulados localmente.
3. **Compuerta Pre-Commit Mandatoria:** Si un test de Nivel 1 falla o supera los 500ms, el commit no debe realizarse hasta refactorizar el slice.
4. **Respeto a la Matriz de Escalamiento:** Si un agente está resolviendo un bug en un slice vertical, tiene terminantemente prohibido disparar el Nivel 3 o invocar Playwright MCP. El Nivel 3 está reservado de forma exclusiva para Quality Gates oficiales de PR o Releases mayores.
