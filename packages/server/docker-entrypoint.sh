#!/bin/sh
set -e

# ==============================================================================
# Entrypoint for notion-entertainment-daemon-api container
# ==============================================================================

# 1. Ensure SQLite data directory exists and has permissive write permissions
mkdir -p /app/data
chmod 777 /app/data 2>/dev/null || true
chmod 666 /app/data/* 2>/dev/null || true

# If custom DATABASE_URL specifies a different directory, ensure it exists as well
if [ -n "$DATABASE_URL" ]; then
  DB_RAW=$(echo "$DATABASE_URL" | sed -e 's/^file://' -e 's/?.*$//')
  DB_DIR=$(dirname "$DB_RAW")
  if [ -n "$DB_DIR" ] && [ "$DB_DIR" != "." ]; then
    mkdir -p "$DB_DIR"
    chmod 777 "$DB_DIR" 2>/dev/null || true
  fi
fi

# 2. Sync database schema idempotently with resilient retries (handles slow HDDs / delayed mounts / SQLITE_BUSY)
echo "[entrypoint] Synchronizing SQLite database schema with prisma db push..."
MAX_ATTEMPTS=20
ATTEMPT=1
DELAY=2
DB_READY=0

while [ "$ATTEMPT" -le "$MAX_ATTEMPTS" ]; do
  if bun run db:push --skip-generate || bun run db:push --skip-generate --accept-data-loss; then
    DB_READY=1
    echo "[entrypoint] Database schema ready (attempt ${ATTEMPT}/${MAX_ATTEMPTS})."
    break
  fi
  echo "[entrypoint] Database not ready yet (attempt ${ATTEMPT}/${MAX_ATTEMPTS}). Retrying in ${DELAY}s..."
  sleep "$DELAY"
  ATTEMPT=$((ATTEMPT + 1))
  if [ "$DELAY" -lt 15 ]; then
    DELAY=$((DELAY * 2))
    if [ "$DELAY" -gt 15 ]; then
      DELAY=15
    fi
  fi
done

if [ "$DB_READY" -ne 1 ]; then
  echo "[entrypoint] Warning: prisma db push did not complete after ${MAX_ATTEMPTS} attempts. Handing over to resilient server retry loop..."
fi

# 3. Hand over process control to CMD, ensuring proper UNIX signal propagation (SIGTERM/SIGINT)
echo "[entrypoint] Starting Daemon API service: $@"
exec "$@"
