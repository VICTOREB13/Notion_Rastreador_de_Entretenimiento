---
name: stack-mobile
description: >-
  Use this stack pack for Mobile engineering based on the Local-First Flutter/Dart model:
  Flutter, Dart, SQLite WAL (sqflite / sqflite_common_ffi), freezed + json_serializable,
  flutter_riverpod, dio, home_widget, Gemini Vision, x18n (.arb), Clean Monolith (<300 LoC),
  Immutable Sentinel Pattern, memoized initialization (_initFuture), mandatory dispose(), and 60 FPS rendering.
auto_load_skills:
  - flutter-production-engineering
  - sqlite-local-first-flutter
  - artifact-standards
permissions:
  browser: false
  terminal: true
  file_system: read_write
---

# Stack Pack Mobile (stack-mobile)

Pilar tecnológico canónico para desarrollo móvil Android e iOS **Local-First** con Flutter, Dart y SQLite en modo WAL.

## Herramientas Canónicas del Stack

> **Política Dinámica de Versiones (Obligatoria):** Sin versiones fijas. Antes de generar código o instalar dependencias, consultar SIEMPRE la última versión estable y API vigente vía `context7` MCP (`resolve-library-id` + `query-docs`) o el registro nativo (`pub.dev` / `flutter pub`); NUNCA asumir ni fijar versiones desde memoria.

- **Framework & Lenguaje:** **Flutter** y **Dart** (Android Primario, iOS).
- **Persistencia & Modelos (`pub.dev`):**
  - `sqflite`: SQLite en Android/iOS con **modo WAL** (`PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`).
  - `sqflite_common_ffi`: SQLite en tests unitarios/integración sobre desktop/CI sin emulador.
  - **`freezed` + `json_serializable`**: *Immutable Sentinel Pattern* (`const` sentinels, `copyWith` seguro, JSON atómico).
- **Estado, Red & Nativo (`pub.dev`):**
  - **`flutter_riverpod`**: Gestión de estado reactiva desacoplada de vistas (<300 LoC).
  - **`dio`**: Sincronización asíncrona en segundo plano con backends Go/Rust (interceptores auth, timeouts y reintentos).
  - **`home_widget`**: Widgets nativos de pantalla de inicio en Android/iOS.
  - **`google_generative_ai` / HTTP Gemini**: IA multimodal (**Gemini Vision**) en dispositivo.
- **Internacionalización & Arquitectura:** **`x18n` + `.arb`** (`x18n check` para paridad multi-proyecto) y **Clean Monolith** (<300 LoC por pantalla o slice).

## Principios de Ingeniería Móvil Obligatorios
1. **Inicialización Memoizada (`_initFuture`):** Aislar la conexión SQLite y carga inicial en un `AsyncMemoizer` o `Future` memoizado para evitar condiciones de carrera (`race conditions`).
2. **Destrucción Obligatoria en `dispose()`:** Liberar explícitamente todo `TextEditingController`, `AnimationController`, `ScrollController`, `FocusNode` y `StreamSubscription` en `dispose()` para sostener **60 FPS** sin fugas.
3. **Rendimiento 60 FPS:** Usar `const` constructors, `RepaintBoundary` en listas dinámicas y `ListView.builder` sin bloqueos del hilo UI.
4. **Local-First Determinista:** Operación 100% funcional offline; persistencia inmediata en SQLite WAL y sincronización en background con `dio`.
5. **Consulta Dinámica de Versión (`context7` MCP / `pub.dev`) & Anti-Bloat:** Antes de generar código o instalar dependencias, consultar SIEMPRE la última versión estable y API vigente vía `context7` MCP (`resolve-library-id` + `query-docs`) o `pub.dev` (`flutter pub`); prohibido asumir o fijar versiones desde memoria o instalar librerías fuera del catálogo.

## Comandos Operativos del Stack
- `flutter test`: Suite completa de pruebas unitarias y de widgets.
- `flutter analyze`: Análisis estático y linter oficial de Dart/Flutter.
- `bunx @x18n/cli check` / `x18n check`: Paridad de archivos `.arb`.
- `flutter build apk --release`: Compilación del paquete binario de producción.
