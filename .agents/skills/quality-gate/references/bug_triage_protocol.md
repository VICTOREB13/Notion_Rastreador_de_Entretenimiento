# Protocolo de Triaje de Bugs y Diagnóstico de Causa Raíz

Guía operativa determinista de 4 pasos para la resolución quirúrgica de defectos, regresiones y anomalías en sistemas basados en Vertical Slice Architecture (VSA).

---

## 1. El Ciclo Determinista de 4 Pasos

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│                         PROTOCOLO DE TRIAJE DE BUGS & CAUSA RAÍZ (4 PASOS)                       │
├──────────────────────────────┬─────────────────────────────────┬─────────────────────────────────┤
│ 1. REPRODUCCIÓN MÍNIMA (RED) │ 2. HIPÓTESIS EXPLÍCITA          │ 3. CORRECCIÓN DELTA (GREEN)     │
├──────────────────────────────┼─────────────────────────────────┼─────────────────────────────────┤
│ • Escribir un test unitario  │ • Analizar stack trace y logs.  │ • Aplicar el cambio mínimo      │
│   aislado que reproduce el   │ • Formular hipótesis formal     │   estrictamente necesario.      │
│   fallo con datos exactos.   │   de causa raíz antes de tocar  │ • Cero refactorizaciones no     │
│ • Confirmar fallo en ROJO.   │   código de producción.         │   solicitadas (Scope Creep = 0).│
├──────────────────────────────┴─────────────────────────────────┴─────────────────────────────────┤
│ 4. OBSERVABILIDAD & CIERRE (ODD)                                                                 │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│ • Instrumentar con logging estructurado (correlationId, contexto, métricas).                     │
│ • Confirmar suite completa en VERDE (<500ms) y certificar paridad SDD.                           │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Detalle Operativo por Paso

### Paso 1: Reproduction Case Minimal (Red Test First)
- **Objetivo:** Aislar el defecto en una prueba automatizada ejecutable localmente.
- **Acción:**
  - Crear un caso de prueba dentro de `features/[slice]/[slice].test.ts` con el prefijo o tag `[Bug Reproducer]`.
  - El test debe ejercitar exactamente el payload o estado que causó el fallo.
  - Ejecutar `bun test` o runner nativo y comprobar que el test falla por la razón esperada, nunca por un error de sintaxis, de entorno o de configuración.

### Paso 2: Explicit Hypothesis Formulation (Formulación de Hipótesis)
- **Objetivo:** Prevenir "blind fixes" (parches a ciegas) y modificaciones impulsivas.
- **Plantilla de Hipótesis:**
  > **Hipótesis:** El fallo `[Código / Error]` es causado por `[Mecanismo específico]` en la función `[Nombre]`, debido a que cuando la entrada contiene `[Condición frontera]`, la lógica asume `[Asunción incorrecta]` en lugar de `[Comportamiento requerido]`.
- **Clasificación Previa:** Determinar si se trata de un **Code Defect** (lógica del slice) o un **Infra/Config Defect** (especificación en `api_spec.md` o `api/<dominio>.md`, tipos, linter, CI o configuración de entorno).

### Paso 3: Delta Fix with Zero Scope Creep (Corrección Delta Quirúrgica)
- **Objetivo:** Minimizar la superficie de cambio (diff mínimo).
- **Reglas:**
  - Editar exclusivamente las líneas necesarias para satisfacer el test en rojo.
  - No renombrar variables adyacentes, no reestructurar carpetas, no cambiar dependencias.
  - Confirmar que el test reproductor pasa a VERDE sin alterar los tests existentes.

### Paso 4: ODD Structured Logging & Instrumentation (Observabilidad)
- **Objetivo:** Garantizar que la causa raíz no pueda volver a ocurrir silenciosamente en producción.
- **Acción:**
  - Agregar log estructurado con `level: "error"` o `"warn"` incluyendo contexto seguro (sin PII ni credenciales).
  - Incluir métricas de observabilidad o healthchecks si aplica.
  - Ejecutar `bun run validate` y `bun test` para garantizar paridad y cero regresiones.

---

## 3. Escala de Severidad del Hallazgo

| Severidad | Criterio | Efecto en el flujo |
| :--- | :--- | :--- |
| `blocker` | Rompe el flujo principal, pierde datos o expone seguridad. | Detiene el merge; vuelve a Construir. |
| `major` | Rompe un caso límite relevante o un contrato SDD. | Detiene el merge; vuelve a Construir. |
| `minor` | Degrada calidad sin romper el flujo. | Se registra como deuda con dueño. |
| `nit` | Estilo o redacción. | Se registra y se resuelve oportunamente. |

---

## 4. Cierre con Walk en Vivo

- Al terminar el triaje, el cambio pasa a la skill `verify` para el Walk en vivo.
- Un `FAIL` del Walk reabre el protocolo desde el Paso 1 con la evidencia del recorrido.
- El veredicto final (`PASS`, `FAIL`, `NOT WALKABLE` o `needs-human`) se adjunta al PR con evidencia cruda de comandos y salidas.
