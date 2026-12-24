# Notion Rastreador de Entretenimiento

Plataforma local-first para sincronizar, enriquecer y visualizar bibliotecas personales de **videojuegos** y **películas** con **Notion** como fuente de verdad (SSoT), telemetría en vivo de **Steam**, metadatos externos (**TMDB**, **RAWG**, **Wikipedia** y **HowLongToBeat**) y enriquecimiento asistido por **IA**.

---

## Arquitectura

El repositorio es un monolito modular compuesto por un daemon en **Go puro** y una vitrina web en **Next.js** (workspace de **Bun**):

| Módulo | Rol | Responsabilidades |
| :--- | :--- | :--- |
| `services/daemon` | Backend daemon Go puro (`CGO_ENABLED=0`) | API REST (`/api/*`), `/healthz`, SSE (`/api/events`), SQLite en modo WAL (`modernc.org/sqlite`), caché local de portadas, workers periódicos de sincronización y exportación JSON |
| `apps/web` | Showcase web standalone | Panel interactivo con tipografía variable Allo Friendly, filtros en 2 niveles, métricas, racha diaria, estado de juego en vivo y reverse proxy dinámico hacia el daemon |

---

## Capacidades Principales

- **Sincronización Notion-first con SSoT autoritativa:** reconciliación bidireccional para videojuegos y películas con mutex (`SyncCoordinator`), lookback de 2 minutos sobre `last_edited_time`, lectura de bloques de reseñas, caché local de portadas S3 (`COVERS_DIR`) y empuje seguro de sesiones/horas de Steam.
- **Seguimiento en vivo de Steam:** detección de sesión activa, período de gracia (*debounce*), registro de sesiones y cálculo de racha diaria.
- **Enriquecimiento de metadatos:** portadas, sinopsis, géneros, enlaces de Wikipedia y duraciones estimadas desde TMDB, RAWG y HowLongToBeat.
- **Enriquecimiento por IA configurable:** inferencia estructurada con Google Gemini (proveedor activo, ejecución individual o por lotes y prueba de conexión), con esquema preparado para proveedores adicionales (DeepSeek, Groq y Ollama local; ver ADR-004 en [Arquitectura del sistema](artifacts/architecture/architecture.md)).
- **Eventos en tiempo real, healthcheck nativo y respaldo:** actualizaciones en vivo mediante Server-Sent Events (`/api/events`), flag `-healthcheck` para contenedores `scratch`, *checkpoint* WAL en cierre ordenado y descarga JSON (`/api/backup/export`) con credenciales enmascaradas.

---

## Vista Previa

- [Rastreador de Videojuegos en Notion](https://wave-sheep-2ac.notion.site/Rastreador-de-Videojuegos-29094bde8dc780989bcde4c10d572e1b?source=copy_link)
- [Rastreador de Películas en Notion](https://wave-sheep-2ac.notion.site/Rastreador-de-Peliculas-2c794bde8dc780dd941fce278b0b399f?source=copy_link)

---

## Documentación Viva

- [Visión general del proyecto](artifacts/project_overview.md)
- [Arquitectura del sistema](artifacts/architecture/architecture.md)
- [Especificación de API](artifacts/architecture/api_spec.md)
- [Sistema de diseño](artifacts/architecture/design_system.md)
- [Historial de cambios](artifacts/CHANGELOG.md)
- [Protocolo operativo VE-CORE](AGENTS.md)
- [Guía de arquitectura de agentes](.agents/documentation/DOC_Arquitectura_Agentes.md)

---

## Configuración

Copia `.env.example` a `.env` y define las variables que apliquen a tu entorno:

| Variable | Uso |
| :--- | :--- |
| `HOST_PORT_WEB` / `HOST_PORT_API` | Puertos externos del showcase web (`20010`) y del daemon API (`20011`) |
| `PORT` / `HOST` | Puerto y host internos del daemon |
| `DATABASE_URL` | Ruta del archivo SQLite local (`file:/app/data/entertainment.db` en Docker) |
| `COVERS_DIR` | Directorio de caché local de portadas (`/app/data/covers` en Docker) |
| `NOTION_TOKEN` | Token de integración de Notion |
| `DB_ID_GAMES` / `DB_ID_MOVIES` | IDs de las bases de datos de videojuegos y películas en Notion |
| `NOTION_POLL_INTERVAL_MS` | Intervalo de sincronización con Notion |
| `STEAM_KEY` / `STEAM_USER_ID` | Credenciales de Steam Web API e ID de Steam de 64 bits |
| `STEAM_POLL_INTERVAL_MS` / `STEAM_GRACE_PERIOD_MS` | Intervalo de sondeo y período de gracia para sesiones en vivo |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Clave y modelo por defecto de Google Gemini |
| `TMDB_KEY` / `RAWG_KEY` | Claves opcionales para enriquecimiento de películas y videojuegos |
| `INTERNAL_API_URL` / `NEXT_PUBLIC_API_URL` | URLs internas y públicas para el proxy dinámico de la interfaz web |

---

## Despliegue con Docker Compose (Zero-Local-Compile)

Las imágenes se publican en GitHub Container Registry (GHCR) para despliegue directo sin compilación local (`scratch` para el daemon Go y Bun Alpine standalone para la vitrina web — 100% Go + Bun, sin Node en los contenedores):

```sh
cp .env.example .env
docker compose pull
docker compose up -d
```

- **Showcase web:** `http://localhost:20010`
- **Daemon API (healthcheck):** `http://localhost:20011/healthz`

---

## Desarrollo Local y Verificación

```sh
bun install --frozen-lockfile

# Daemon Go (services/daemon)
bun run daemon:dev
bun run daemon:vet
bun run daemon:test
bun run daemon:build

# Vitrina Web (apps/web)
bun run web:dev
bun run web:build
bun run typecheck

# Verificación de arnés y pruebas
bun run check        # tipos y sintaxis del arnés
bun run lint         # linting estático
bun run fmt:check    # verificación de formato
bun run validate     # contratos SDD, Living Docs, Score y auditoría de tests
bun run test:harness # suites del arnés
bun run test:app     # suites de apps/web
bun run check:all    # verificación completa
```

Para documentación y versiones vigentes de frameworks o librerías externas, consulta siempre mediante el MCP `context7` (no se fijan versiones en la documentación del repositorio).

---

## Licencia y Créditos

Basado en la estructura del [template original de Notion](https://www.notion.com/templates/video-games-tracker). Distribuido bajo licencia **MIT**.

Creado por [Victor Esparragoza](https://github.com/VICTOREB13).
