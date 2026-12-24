# Pull Request — VE-CORE v2

## Issue vinculado y Milestone

- **Closes #**: <!-- ej. Closes #1 -->
- **Milestone**: <!-- ej. VE-CORE v2.0.0 -->
- **Slice / módulo afectado**: <!-- ej. resource, verify, harness -->

## Nivel de riesgo

Marca uno:

- [ ] `risk:tier-0` — cambio localizado sin impacto contractual (docs, estilos, tests aislados)
- [ ] `risk:tier-1` — cambio de comportamiento en un slice o contrato (`api_spec.md` / `api/<dominio>.md` / `architecture.md`)
- [ ] `risk:tier-2` — cambio transversal, de seguridad o de datos (migraciones, auth, release)

## Walk en vivo (`verify`)

Veredicto del recorrido real de extremo a extremo:

- [ ] `PASS` — recorrido ejecutado con evidencia completa
- [ ] `FAIL` — fallo detectado; vuelve a Construir
- [ ] `NOT WALKABLE` — cambio sin superficie ejecutable (justificar abajo)
- [ ] `needs-human` — requiere intervención o decisión humana (escalado al coordinador)

**Justificación (`NOT WALKABLE` / `needs-human`):**
<!-- Una frase clara: por qué no hay superficie ejecutable o qué decisión humana se necesita. -->

**Evidencia del Walk (comandos, código de salida, rutas/UI o contratos verificados):**

| Paso | Comando o ruta | Exit code | Resultado observado |
| :--- | :--- | :--- | :--- |
| 1 | `bun run check:all` | `0` | <!-- ej. 0 fallos, tests en verde --> |
| 2 | <!-- ruta / endpoint / CLI --> | <!-- 0 / 400 / 200 --> | <!-- salida real --> |
| 3 | <!-- DOM medido en UI, si aplica --> | <!-- nodos < 800 --> | <!-- consola sin errores --> |

**Independencia del Walk:** en `risk:tier-1` y `risk:tier-2`, un worker independiente (`W2 Live-Walker` vía `orca orchestration worker-start`) ejecutó el recorrido. El builder no se auto-aprueba.

## Checklist

- [ ] `bun run check:all` en verde (tipos, contratos, artefactos, skills y tests)
- [ ] Paridad SDD verificada con `bun run lint:contracts` (si aplica a proyectos con API HTTP/RPC)
- [ ] Tests co-localizados en el slice (`[slice].test.ts` / `_test.go` / `_test.dart` / `#[cfg(test)]`) con Tríada Canónica
- [ ] Sin versiones fijadas de frameworks o librerías en docs, skills o artefactos (consultar documentación vigente vía `context7`)
- [ ] Presupuesto DOM respetado si hay UI (`<800` óptimo, `800–1399` advertencia, `≥1400` fatal)
- [ ] Living Docs aplicables en `artifacts/` actualizados orgánicamente y validados (`bun run test:artifacts` vía `bun run check:all`)
