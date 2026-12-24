# Plantillas Canónicas de Pruebas (Test Craft)

Este documento reúne las plantillas canónicas de referencia para escribir pruebas unitarias de rebanadas verticales (VSA) bajo el patrón de la **Tríada Canónica de Slice**:
1. **Contrato de Esquema y Boundary (Validación de entrada y rechazo)**
2. **Happy Path de Negocio (Cómputo principal y mutación exitosa)**
3. **Invariantes de Dominio y Casos Límite (Edge Cases, límites y errores de dominio)**

---

## 1. Plantilla TypeScript / Bun (Hono RPC + Zod/TypeBox)

Ubicación canónica: `src/features/[slice]/[slice].test.ts`

```typescript
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { createResourceRoute } from "./resource.route";
import { resourceSchema } from "./resource.schema";
import { ResourceService } from "./resource.service";

describe("Vertical Slice: resource (Canonical Triad)", () => {
  let app: Hono;
  let service: ResourceService;

  beforeEach(() => {
    // Aislamiento completo de estado entre pruebas
    service = new ResourceService();
    app = new Hono().route("/", createResourceRoute(service));
  });

  afterEach(() => {
    // Limpieza determinista
  });

  // =========================================================================
  // 1. Contrato de Esquema y Boundary (Validation & Schema Contract)
  // =========================================================================
  describe("1. Boundary & Schema Contract", () => {
    it("rechaza payload malformado con error de validación 400 Bad Request", async () => {
      const invalidPayload = {
        name: "", // Infracción: string vacío no permitido
        limit: -5, // Infracción: número negativo no permitido
      };

      const res = await app.request("/api/resource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(invalidPayload),
      });

      expect(res.status).toBe(400);
      const body = await res.json();

      // Deep Assertion: Verificar estructura de error exacta
      expect(body).toMatchObject({
        error: "Validation failed",
        details: expect.arrayContaining([
          expect.objectContaining({ path: "name" }),
          expect.objectContaining({ path: "limit" }),
        ]),
      });
    });

    it("valida tipos estrictos según el esquema de entrada", () => {
      const parsed = resourceSchema.safeParse({ name: "Recurso Válido", limit: 10 });
      expect(parsed.success).toBe(true);

      if (parsed.success) {
        expect(parsed.data).toEqual({
          name: "Recurso Válido",
          limit: 10,
        });
      }
    });
  });

  // =========================================================================
  // 2. Happy Path de Negocio (Core Business Flow)
  // =========================================================================
  describe("2. Business Happy Path", () => {
    it("crea un nuevo recurso y responde con 201 Created y payload determinista", async () => {
      const validPayload = { name: "Entidad Nuclear", limit: 5 };

      const res = await app.request("/api/resource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validPayload),
      });

      expect(res.status).toBe(201);
      const body = await res.json();

      // Deep Assertion: Comprobación estricta de campos y estado resultante
      expect(body).toMatchObject({
        id: expect.stringMatching(/^[a-z0-9_-]+$/i),
        name: "Entidad Nuclear",
        limit: 5,
        status: "active",
      });

      // Verificación en servicio para confirmar mutación real
      const stored = await service.findById(body.id);
      expect(stored).toEqual({
        id: body.id,
        name: "Entidad Nuclear",
        limit: 5,
        status: "active",
      });
    });
  });

  // =========================================================================
  // 3. Invariantes de Dominio y Casos Límite (Invariants & Edge Cases)
  // =========================================================================
  describe("3. Domain Invariants & Edge Cases", () => {
    it("retorna 404 Not Found cuando el recurso solicitado no existe", async () => {
      const res = await app.request("/api/resource/non-existent-id");
      expect(res.status).toBe(404);

      const body = await res.json();
      expect(body).toEqual({
        error: "Resource not found",
        code: "RESOURCE_NOT_FOUND",
      });
    });

    it("impide registrar recursos duplicados violando la invariante de unicidad", async () => {
      await service.create({ name: "Unico", limit: 1 });

      const res = await app.request("/api/resource", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Unico", limit: 1 }),
      });

      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body).toEqual({
        error: "Resource already exists",
        conflictField: "name",
      });
    });
  });
});
```

---

## 2. Plantilla Flutter / Dart (Clean Monolith / ValueNotifier / Repository)

Ubicación canónica: `test/features/[slice]/[slice]_test.dart`

```dart
import 'package:flutter_test/flutter_test.dart';

// Importaciones del slice vertical
// import 'package:app/features/resource/resource_controller.dart';
// import 'package:app/features/resource/resource_repository.dart';
// import 'package:app/features/resource/resource_model.dart';

void main() {
  group('Vertical Slice: Resource (Canonical Triad)', () {
    late FakeResourceRepository repository;
    late ResourceController controller;

    setUp(() {
      repository = FakeResourceRepository();
      controller = ResourceController(repository: repository);
    });

    tearDown(() {
      controller.dispose();
    });

    // =======================================================================
    // 1. Contrato de Esquema y Boundary (Validation & Boundary)
    // =======================================================================
    group('1. Boundary & Schema Contract', () {
      test('rechaza entidad con nombre vacío o límite menor a 1', () {
        expect(
          () => ResourceModel(id: '1', name: '', limit: 0),
          throwsA(isA<ArgumentError>().having(
            (e) => e.message,
            'message',
            contains('Invalid resource boundary'),
          )),
        );
      });

      test('serializa y deserializa JSON preservando inmutabilidad', () {
        final json = {'id': 'r-1', 'name': 'Item', 'limit': 10};
        final model = ResourceModel.fromJson(json);

        expect(model.id, equals('r-1'));
        expect(model.name, equals('Item'));
        expect(model.limit, equals(10));
        expect(model.toJson(), equals(json));
      });
    });

    // =======================================================================
    // 2. Happy Path de Negocio (Core Business Flow)
    // =======================================================================
    group('2. Business Happy Path', () {
      test('agrega recurso y emite estado exitoso de forma síncrona/determinista', () async {
        expect(controller.state.items, isEmpty);

        await controller.addResource(name: 'Producto A', limit: 3);

        // Deep Assertion: Verificar estado exacto emitido
        expect(controller.state.status, equals(ResourceStatus.success));
        expect(controller.state.items.length, equals(1));
        expect(controller.state.items.first.name, equals('Producto A'));
        expect(controller.state.items.first.limit, equals(3));
      });
    });

    // =======================================================================
    // 3. Invariantes de Dominio y Casos Límite (Invariants & Edge Cases)
    // =======================================================================
    group('3. Domain Invariants & Edge Cases', () {
      test('mantiene lista inmutable ante errores de repositorio', () async {
        repository.simulateError = true;

        await controller.addResource(name: 'Fallo Forzado', limit: 2);

        expect(controller.state.status, equals(ResourceStatus.failure));
        expect(controller.state.items, isEmpty);
        expect(controller.state.errorMessage, equals('Persistence error'));
      });

      test('rechaza inserción cuando se excede la capacidad máxima del dominio', () async {
        repository.seedItems(List.generate(10, (i) => ResourceModel(id: '$i', name: 'R$i', limit: 1)));

        await controller.addResource(name: 'Excedente', limit: 1);

        expect(controller.state.status, equals(ResourceStatus.capacityExceeded));
        expect(controller.state.items.length, equals(10));
      });
    });
  });
}
```
