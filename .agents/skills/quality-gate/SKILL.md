---
name: quality-gate
description: >-
  Use this skill to audit system quality, enforce the 3-tier testing pyramid, measure real DOM node budgets
  (<800 optimal, >=1400 fatal), classify Code Defect vs Infra/Config Defect, verify SkillScorer >= 90,
  and hand the change to the verify skill for the live walk.
auto_load_skills:
  - ux-heuristics
  - vercel-react-best-practices
  - design-everyday-things
  - artifact-standards
permissions:
  browser: true
  terminal: true
  file_system: read_write
---

# Quality Gate & Testing Pyramid (quality-gate)

Capacidad metodológica de certificación de calidad técnica, auditoría de severidad y diagnóstico determinista de causa raíz.

## Reglas de Oro y Directivas Operativas
1. **Pirámide de Testing de 3 Niveles:** Nivel 1 (Unitario/Slice <500ms pre-commit), Nivel 2 (Smoke Headless 2-4s pre-PR), Nivel 3 (Auditoría ODD con Playwright MCP en PRs y releases).
2. **Presupuesto de Complejidad DOM:** <800 nodos óptimo (aprobación), 800-1399 advertencia justificada, ≥1400 infracción fatal mandatoria (`STATUS: REVISION REQUIRED`).
3. **Auditoría de Severidad:** Cada hallazgo se clasifica como `blocker`, `major`, `minor` o `nit`. Solo `blocker` y `major` impiden el merge; `minor` y `nit` se registran como deuda con dueño.
4. **Paso 1 Bug Triage (Reproduction Case Minimal):** Crear un test determinista en el slice que reproduzca el fallo en ROJO (`RED`) antes de modificar código (`references/bug_triage_protocol.md`).
5. **Paso 2 Bug Triage (Explicit Hypothesis Formulation):** Formular y documentar la hipótesis formal de causa raíz distinguiendo Code Defect de Infra/Config Defect; cero parches a ciegas.
6. **Paso 3 Bug Triage (Delta Fix with Zero Scope Creep):** Aplicar el cambio mínimo indispensable para poner el test en VERDE (`GREEN`); prohibido refactorizar código adyacente o expandir alcance.
7. **Paso 4 Bug Triage (ODD Logging & Instrumentation):** Instrumentar con logging estructurado seguro (correlationId, contexto) y verificar contratos SDD y suite en verde.
8. **Diagnóstico y Publicación en PR:** Clasificar origen (Code Defect vs Infra/Config Defect) y registrar el resultado en la revisión del Pull Request y en el Walk en vivo.
9. **Evaluación Cuantitativa SkillScorer VE-CORE (0-100 pts):** Ejecutar obligatoriamente `bun run score:skills` antes de autorizar el merge/release. Requiere puntuación mínima de 90/100 pts (`STATUS: CERTIFIED / MERGE READY`).

## Protocolo de Triaje de Bugs y Causa Raíz (Bug Triage Protocol)
Ante cualquier falla, regresión o anomalía, ejecutar estrictamente este protocolo secuencial de 4 pasos (ver `references/bug_triage_protocol.md`):
- **1. Reproduction Case Minimal (Red Test First):** Crear un test automatizado determinista en el slice vertical que reproduzca exactamente el fallo. Confirmar que falla en ROJO (`RED`) antes de tocar código de producción.
- **2. Explicit Hypothesis Formulation:** Formular y documentar explícitamente la hipótesis de causa raíz basada en el stack trace, código y logs, distinguiendo si es **Code Defect** o **Infra/Config Defect**. Cero parches a ciegas.
- **3. Delta Fix with Zero Scope Creep:** Aplicar el cambio mínimo estrictamente necesario en el slice para que el test reproductor pase a VERDE (`GREEN`). Prohibido refactorizar código ajeno o ampliar el alcance.
- **4. ODD Structured Logging & Instrumentation:** Instrumentar la ruta con logging estructurado y contexto seguro para evitar regresiones silenciosas. Certificar contratos SDD y suite en verde.

## Evaluación Cuantitativa SkillScorer VE-CORE (4 Dimensiones x 25 pts)
- **Dimensión 1 (SDD - 25 pts):** 0 endpoints huérfanos/missing (`lint_contracts.ts`, 15 pts) y validación Zod/schema `.strict()` en rutas (10 pts; en proyectos sin API HTTP se omite SDD orgánicamente).
- **Dimensión 2 (Estructura - 25 pts):** Archivos <300 LoC en slices y <500 general (15 pts) y presupuesto DOM sobre HTML reales `<800` óptimo (10 pts).
- **Dimensión 3 (TDD Craft - 25 pts):** Tríada Canónica completa (10 pts), cero timers arbitrarios ni aserciones superficiales (10 pts) y aserciones profundas (5 pts).
- **Dimensión 4 (Gobernanza Orgánica - 25 pts):** Living Docs orgánicos válidos en `artifacts/` (15 pts) y Directiva Anti-Slop en UI/código (10 pts).
- **Umbral de Certificación:** `>= 90 pts` (`STATUS: CERTIFIED / MERGE READY`). `< 90 pts` (`STATUS: REVISION REQUIRED`).

## Presupuesto DOM & Diagnóstico de Causa Raíz
- **Presupuesto DOM:** `< 800 nodos` (óptimo), `800 - 1399 nodos` (advertencia justificada), `≥ 1400 nodos` (infracción fatal `STATUS: REVISION REQUIRED`).
- **Code Defect:** Falla intrínseca de sintaxis, lógica de negocio o aserciones en el código del slice. Se solventa modificando el código de la feature.
- **Infra/Config Defect:** Living Doc inválido, especificación incompleta en `api_spec.md` o `api/<dominio>.md` (si hay API), `SKILL.md` desactualizado, linter mal configurado o CI distinto al local.

## Colaboración con `verify`
- `quality-gate` certifica calidad estática y suite; `verify` ejecuta el Walk en vivo del flujo real.
- Un PR no se abre ni se mergea con `score:skills < 90` ni con el Walk en `FAIL`.
- La evidencia cruda del Walk (`PASS`, `FAIL`, `NOT WALKABLE`, `needs-human`) se adjunta directamente en el PR.
