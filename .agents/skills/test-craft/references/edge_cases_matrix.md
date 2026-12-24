# Matriz Sistemática de Casos Límite (Edge Cases Matrix)

Esta matriz proporciona el catálogo canónico de vectores de prueba de frontera para implementar en la dimensión **3. Invariantes de Dominio y Casos Límite (Edge Cases)** de la Tríada Canónica de Slice (`test-craft`).

---

## 1. Catálogo Sistemático de Vectores de Frontera

| Categoría | Vector / Payload de Prueba | Riesgo Mitigado | Comportamiento Esperado |
| :--- | :--- | :--- | :--- |
| **Colecciones & Strings Vacíos** | `[]`, `""`, `{}`, whitespace puro (`"   "`, `\t\n`) | Crash por índice fuera de rango, deserialización nula, bypass de obligatoriedad | Validación de esquema rechaza con 400 Bad Request, o servicio retorna colección vacía consistente sin mutar estado. |
| **Límites Numéricos** | `0`, `-1`, `-Infinity`, `Number.MAX_SAFE_INTEGER`, `Number.MIN_SAFE_INTEGER`, decimales (`0.1 + 0.2`) | Desbordamiento entero, división por cero, cálculos de saldo negativo, pérdida de precisión IEEE-754 | Rechazo en frontera (Zod `.min()`, `.max()`, `.int()`) o manejo determinista de redondeo bancario sin excepciones no controladas. |
| **Nulos, Indefinidos & Tipos Falsy** | `null`, `undefined`, `NaN`, `false` | Type coercion inesperado en JavaScript/TypeScript, dereferenciación de puntero nulo | Rechazo temprano en parsing de DTO/Schema; el dominio jamás recibe nulos no declarados en tipos opcionales. |
| **Unicode & Caracteres Especiales** | Emojis (`🚀🔥`), caracteres zero-width (`\u200B`), RTL (`\u202E`), tildes/acentos, símbolos matemáticos | Corrupción de codificación UTF-8, fallos en conteo de longitud de string, bypass de sanitización | Preservación de contenido UTF-8 intacto, o normalización de strings (`String.prototype.normalize('NFC')`). |
| **Inyección & Cadenas Maliciosas** | `"' OR 1=1 --"`, `<script>alert(1)</script>`, `../../etc/passwd`, `${jndi:ldap:...}` | Inyección SQL/NoSQL, Cross-Site Scripting (XSS), Path Traversal | Sanitización en capas perimetrales, uso estricto de queries parametrizadas (Prisma/Reylo) y encoding de salida. |
| **Payloads Malformados & Truncados** | JSON truncado (`{"a":`), campos extra no reconocidos, tipo string en campo numérico (`"id": "abc"` donde espera int) | Deserialización corrupta, contaminación de prototipo, bypass de reglas de negocio | Validación perimetral estricta (`.strict()`); rechazo inmediato con código 400 y diagnóstico del campo inválido. |
| **Límites de Tamaño & DoS** | Strings > 10MB, arrays con 10,000 elementos, anidación profunda de objetos (> 20 niveles) | Agotamiento de memoria (OOM), bloqueo del Event Loop, denegación de servicio | Límites de tamaño en body parser (ej. max 1MB) y schemas con límites explícitos (`.max(500)`). |
| **Timeouts & Simulación de Red** | `AbortSignal.timeout(ms)`, latencia inducida, error 503 Service Unavailable, socket cerrado abruptamente | Bloqueo indefinido de peticiones, retención de sockets, estados inconsistentes en cliente/servidor | Cancelación determinista con `AbortController`, propagación limpia de `DOMException: TimeoutError`, o retries con backoff. |

---

## 2. Aplicación Práctica en la Tríada Canónica

En `features/[slice]/[slice].test.ts`:

```typescript
describe("Vertical Slice: [slice] (Canonical Triad Suite)", () => {
  // 1. Boundary & Schema Contract
  describe("1. Boundary & Schema Contract", () => {
    test("rechaza payloads con strings vacíos o campos faltantes", async () => { /* ... */ });
    test("rechaza tipos incompatibles y campos extra no declarados", async () => { /* ... */ });
  });

  // 2. Business Happy Path
  describe("2. Business Happy Path", () => {
    test("ejecuta el caso de uso central con datos válidos", async () => { /* ... */ });
  });

  // 3. Domain Invariants & Edge Cases (Aplicar Matriz)
  describe("3. Domain Invariants & Edge Cases", () => {
    test("gestiona colecciones vacías [] retornando estado determinista", async () => { /* ... */ });
    test("rechaza cantidades numéricas límite (< 0 o > MAX_SAFE_INTEGER)", async () => { /* ... */ });
    test("preserva cadenas Unicode complejas (emojis, tildes, zero-width)", async () => { /* ... */ });
    test("aborta la operación limpiamente ante timeout de red", async () => { /* ... */ });
  });
});
```

---

## 3. Checklist de Cobertura de Frontera

Antes de finalizar la suite del slice, verificar:
- [ ] **Colecciones Vacías:** ¿Se probaron colecciones vacías (`[]`) y objetos vacíos (`{}`) en inputs y queries?
- [ ] **Límites Numéricos:** ¿Se verificaron los extremos numéricos (`0`, negativos, límites superior/inferior del negocio)?
- [ ] **Unicode & Multibyte:** ¿Se validó el comportamiento ante caracteres Unicode (emojis, acentos, zero-width)?
- [ ] **Payloads Malformados:** ¿Se confirmó que los esquemas de frontera rechacen payloads malformados o con tipos erróneos?
- [ ] **Cancelación & Timeouts:** ¿Las operaciones remotas/asíncronas cuentan con prueba de timeout o cancelación determinista sin timers arbitrarios?
