# Checklist de Inversión de Mutación y Aserciones Profundas

Esta guía define el protocolo de **Mutación Mental** y el estándar de **Aserciones Profundas (Deep Assertions)** para garantizar que ninguna prueba sea un mero trámite superficial.

---

## 1. La Regla de la Mutación Mental

> **"Si se muta un operador o se elimina una condición en el código de producción y ningún test falla, la suite de pruebas es defectuosa."**

Antes de dar un test o slice por concluido, ejecuta mentalmente (o manualmente en caso de duda) los siguientes 5 mutantes sobre el código de producción:

| Tipo de Mutante | Mutación Simulada en Código | Comportamiento Esperado en Suite |
| :--- | :--- | :--- |
| **Operador Relacional** | Cambiar `>` por `>=`, `<` por `<=`, `===` por `!==` | Al menos un test de límite (Boundary) debe **FALLAR**. |
| **Poda de Condicional** | Eliminar o comentar un bloque `if (!valid) { return ... }` | El test de validación debe **FALLAR** con código diferente al esperado. |
| **Retorno Vacío** | Reemplazar retorno con `[]`, `null`, `""` o `{}` por defecto | El test de Happy Path debe **FALLAR** por falta de campos obligatorios. |
| **Omisión de Mutación** | Comentar la línea que persiste o actualiza en memoria/BD | El test debe **FALLAR** al verificar el estado final persistido. |
| **Inversión Booleana** | Cambiar `isValid` por `!isValid` o `true` por `false` | El flujo principal o el contrato de boundary debe **FALLAR**. |

Si todos los tests siguen pasando tras cualquiera de estas mutaciones, el test padece de **aserciones laxas** o **mocks tautológicos**.

---

## 2. Guía de Aserciones Profundas (Deep Assertions)

Quedan estrictamente prohibidas las aserciones cosméticas que no verifican los datos reales.

### Tabla Comparativa: Aserción Superficial vs. Aserción Profunda

| ❌ Aserción Superficial (Prohibida) | ✅ Aserción Profunda (Mandatoria) | Justificación |
| :--- | :--- | :--- |
| `expect(res).toBeDefined()` | `expect(res).toMatchObject({ id: "123", status: "active" })` | `toBeDefined()` aprueba objetos vacíos `{}` o estados erróneos. |
| `expect(res.status).toBeTruthy()` | `expect(res.status).toBe(200)` | `toBeTruthy()` aprueba `404`, `500` si vienen como strings o números no cero. |
| `expect(items.length).toBeGreaterThan(0)` | `expect(items).toHaveLength(2); expect(items[0].id).toBe("item-1")` | No valida la cantidad esperada ni el contenido de la lista. |
| `expect(res.body).not.toBeNull()` | `expect(res.body).toEqual({ user: { id: "u-1", email: "a@b.com" } })` | Un cuerpo con `{ error: "crash" }` no es nulo pero es incorrecto. |
| `expect(mockFn).toHaveBeenCalled()` | `expect(mockFn).toHaveBeenCalledWith(expectedPayload)` | Verifica que los argumentos suministrados cumplan el contrato. |

---

## 3. Checklist de Verificación Pre-Commit

Marca cada casilla antes de enviar código a revisión:

> **Automatizado vs. manual:** `audit_test_suite.ts` solo automatiza la detección de patrones superficiales (`toBeDefined()`, `toBeTruthy()`, `not.toBeNull()`, `not.toBeUndefined()`), LoC y tríada; la mutación mental, el resto de aserciones y la velocidad son revisión manual. El presupuesto `<500ms` es un objetivo operativo que el script no mide.

- [ ] **Boundary verificado:** ¿Hay al menos un test que envíe un payload inválido y verifique el código de error y mensaje exacto?
- [ ] **Mutación mental de límites:** Si cambio `>=` por `>` en la validación de límite, ¿el test correspondiente se rompe?
- [ ] **Mutación mental de condición:** Si comento el `if` que valida unicidad o permisos, ¿falla la suite inmediatamente?
- [ ] **Cero `toBeDefined()` solitarios:** ¿Todas las aserciones verifican valores concretos o esquemas completos con `toEqual` / `toMatchObject`?
- [ ] **Cero flakiness:** ¿El archivo está 100% libre de `sleep()`, `setTimeout()` o delays artificiales?
- [ ] **Límite LoC:** ¿El archivo de tests tiene menos de 300 líneas de código?
- [ ] **Velocidad:** ¿La suite completa de la rebanada corre en menos de 500ms con `bun test`? (objetivo operativo; `audit_test_suite.ts` no mide duración)
