---
name: verify
description: >-
  Use this skill to verify a change end to end before opening a pull request: run the mandatory
  Build -> Live Walk [PASS | FAIL | NOT WALKABLE] -> PR -> Checks -> Merge flow, record real command
  evidence and exit codes, escalate with needs-human, and keep the walk independent on risk tier 1 and 2.
auto_load_skills:
  - quality-gate
  - test-craft
  - artifact-standards
permissions:
  browser: true
  terminal: true
  file_system: read_write
---

# Walk en Vivo & Verificación End-to-End (verify)

Capacidad única de verificación: sustituye a la auditoría ceremonial por un recorrido real del flujo, con evidencia ejecutable y un veredicto explícito antes de abrir el PR.

## Flujo Obligatorio

```text
+--- [ ENTREGA VE-CORE v2 ] ------+
| 1. Construir                    |
| 2. Walk en vivo                 |
|    [PASS | FAIL | NOT WALKABLE] |
| 3. PR                           |
| 4. Checks (CI)                  |
| 5. Merge                        |
+---------------------------------+
```

1. **Construir:** el builder (W1) implementa el slice, los contratos SDD y los tests co-localizados, y ejecuta `bun run check:all` en local.
2. **Walk en vivo:** se recorre el cambio de extremo a extremo con comandos reales, rutas reales o contratos reales. Sin este veredicto no se abre el PR.
3. **PR:** el PR declara el veredicto del Walk, el `risk:tier-*` y el issue vinculado (`Closes #N`).
4. **Checks:** CI ejecuta `bun run check:all` (validación completa de Living Docs incluida).
5. **Merge:** solo con Walk en `PASS` (o `NOT WALKABLE` justificado) y checks en verde.

## Taxonomía de Veredictos

- **`PASS`:** recorrido real extremo a extremo ejecutado. Evidencia obligatoria: comandos exactos, código de salida, y rutas/UI o contratos verificados. Sin evidencia no hay `PASS`.
- **`FAIL`:** el recorrido detectó un fallo. El flujo vuelve a Construir; el PR no se abre.
- **`NOT WALKABLE`:** el cambio no tiene superficie ejecutable (por ejemplo solo documentación, plantillas o configuración). Exige justificación explícita de por qué no hay nada que recorrer.
- **`needs-human`:** la verificación requiere una decisión o intervención humana (credenciales, entorno externo, criterio de negocio). Se escala al coordinador y se detiene el flujo.

## Regla de Independencia (Anthropic Verification)

- En cambios `risk:tier-1` y `risk:tier-2`, el Walk en vivo lo ejecuta un worker independiente: **W2 Live-Walker** despachado con `orca orchestration worker-start`. El builder **no** se auto-aprueba.
- En `risk:tier-0` el builder puede ejecutar el Walk y adjuntar la evidencia, pero el veredicto sigue siendo revisable por W3.
- El Live-Walker reporta evidencia cruda (comando, salida, exit code). No reescribe el cambio para hacerlo pasar: si falla, devuelve `FAIL`.

## Evidencia Mínima por Tipo de Cambio

| Superficie | Recorrido mínimo | Evidencia |
| :--- | :--- | :--- |
| API / slice | Invocar el endpoint real o el caso de uso con datos válidos e inválidos | Comando, respuesta, `status`, exit code |
| UI | Abrir la vista real y recorrer el flujo principal | Ruta, captura o DOM medido, consola sin errores |
| CLI / script | Ejecutar el binario con sus banderas documentadas | Comando, salida, exit code |
| Documentación / plantillas | Revisar enlaces y validar artefactos | `bun run test:artifacts`, enlaces resueltos |
| Contratos SDD | Cruzar `api_spec.md` (o `api/<dominio>.md`) con el código | `bun run lint:contracts`, 0 drift |

## Presupuesto y Observabilidad

- Presupuesto DOM durante el Walk: `<800` nodos óptimo, `800–1399` advertencia, `≥1400` fatal. Cero errores en consola.
- Registrar el Walk en el PR con la tabla: paso, comando, exit code, resultado observado.
- Si el Walk supera 5 minutos o requiere servicios externos no disponibles, devolver `needs-human` en lugar de simular la evidencia.

## Handoff

- `PASS` -> W3 Risk Reviewer revisa el diff y el PR avanza a Checks.
- `FAIL` -> vuelve a W1 con el comando y la salida que falló.
- `NOT WALKABLE` -> el PR avanza con la justificación escrita en la sección Walk en vivo.
- `needs-human` -> escalamiento al coordinador con la decisión concreta que se necesita.
