# Notion Rastreador de Entretenimiento

Plataforma local-first para sincronizar, enriquecer y visualizar bibliotecas personales de **videojuegos** y **películas** con sincronización bidireccional frente a **Notion**, telemetría en vivo de **Steam**, metadatos externos (**TMDB**, **RAWG**, **Wikipedia** y **HowLongToBeat**) y enriquecimiento asistido por **IA**.

---

## Arquitectura

El repositorio es un monolito modular organizado en workspaces:

| Paquete | Rol | Responsabilidades |
| :--- | :--- | :--- |
| `packages/database` | Persistencia local | SQLite en modo WAL, esquema y repositorios tipados, normalización de títulos y semillas |
| `packages/server` | Backend daemon HTTP/RPC | API REST/RPC (`/api/*`), `/healthz`, SSE (`/api/events`), workers periódicos de sincronización y exportación JSON |
| `apps/web` | Showcase web | Panel interactivo con filtros, métricas, racha diaria, estado de juego en vivo y panel de configuración de IA |

---

## Capacidades Principales

- **Sincronización bidireccional con Notion:** polling delta incremental para videojuegos y películas con protección contra bucles y contra sobrescritura de campos editados manualmente.
- **Seguimiento en vivo de Steam:** detección de sesión activa, período de gracia (*debounce*), registro de sesiones y cálculo de racha diaria.
- **Enriquecimiento de metadatos:** portadas, sinopsis, géneros, enlaces de Wikipedia y duraciones estimadas desde TMDB, RAWG y HowLongToBeat.
- **Enriquecimiento por IA configurable:** inferencia estructurada con Google Gemini (proveedor activo, ejecución individual o por lotes y prueba de conexión), con esquema preparado para proveedores adicionales (DeepSeek, Groq y Ollama local; ver ADR-004 en `artifacts/architecture/architecture.md`).
- **Eventos en tiempo real y respaldo:** actualizaciones en vivo mediante Server-Sent Events (`/api/events`) y descarga de respaldo en JSON (`/api/backup/export`) con credenciales sensibles enmascaradas.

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
| `PORT` / `HOST` | Puerto y host internos del servidor |
| `DATABASE_URL` | Ruta del archivo SQLite local |
| `NOTION_TOKEN` | Token de integración de Notion |
| `DB_ID_GAMES` / `DB_ID_MOVIES` | IDs de las bases de datos de videojuegos y películas en Notion |
| `NOTION_POLL_INTERVAL_MS` | Intervalo de sincronización con Notion |
| `STEAM_KEY` / `STEAM_USER_ID` | Credenciales de Steam Web API e ID de Steam de 64 bits |
| `STEAM_POLL_INTERVAL_MS` / `STEAM_GRACE_PERIOD_MS` | Intervalo de sondeo y período de gracia para sesiones en vivo |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Clave y modelo por defecto de Google Gemini |
| `TMDB_KEY` / `RAWG_KEY` | Claves opcionales para enriquecimiento de películas y videojuegos |
| `INTERNAL_API_URL` / `NEXT_PUBLIC_API_URL` | URLs internas y públicas para el proxy de la interfaz web |

---

## Despliegue con Docker Compose

Las imágenes se publican en GitHub Container Registry (GHCR) para despliegue directo sin compilación local:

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
bun run db:generate
bun run db:push

# Servicios
bun run server:dev
bun run web:dev

# Verificación de arnés y pruebas
bun run check        # tipos y sintaxis del arnés
bun run lint         # linting estático
bun run fmt:check    # verificación de formato
bun run validate     # contratos SDD, Living Docs, Score y auditoría de tests
bun run test:harness # suites del arnés
bun run test:app     # suites de packages y apps
bun run check:all    # verificación completa
```

Para documentación y versiones vigentes de frameworks o librerías externas, consulta siempre mediante el MCP `context7` (no se fijan versiones en la documentación del repositorio).

---

## Licencia y Créditos

Basado en la estructura del [template original de Notion](https://www.notion.com/templates/video-games-tracker). Distribuido bajo licencia **MIT**.

Creado por [Victor Esparragoza](https://github.com/VICTOREB13).
