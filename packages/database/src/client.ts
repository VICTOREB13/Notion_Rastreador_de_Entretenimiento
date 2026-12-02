import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "file:./data/entertainment.db";
}

/**
 * Defensa en profundidad: asegura que el directorio de la base de datos SQLite exista
 * antes de instanciar PrismaClient o ejecutar operaciones en disco.
 */
export function ensureDatabaseDirectory(url: string | undefined = process.env.DATABASE_URL): void {
  if (!url || !url.startsWith("file:")) return;
  let rawPath = url.replace(/^file:/, "").split("?")[0];
  if (!rawPath || rawPath.startsWith(":memory:")) return;

  // Normalizar file:///C:/path en Windows y file:///app/data en POSIX
  if (/^\/{1,3}[a-zA-Z]:/.test(rawPath)) {
    rawPath = rawPath.replace(/^\/{1,3}/, "");
  } else if (/^\/{3,}/.test(rawPath)) {
    rawPath = rawPath.replace(/^\/{2}/, "");
  }

  const dbDir = path.dirname(rawPath);
  if (dbDir && dbDir !== "." && dbDir !== "") {
    try {
      fs.mkdirSync(dbDir, { recursive: true });
    } catch {
      // Ignorar si el directorio ya existe o no se puede crear en este entorno
    }
  }
}

// Asegurar existencia del directorio previo a instanciar PrismaClient
ensureDatabaseDirectory(process.env.DATABASE_URL);

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Aplica pragmas de SQLite para concurrencia, resiliencia y modo WAL.
 * - WAL (Write-Ahead Logging): Permite lecturas y escrituras simultáneas sin bloqueos.
 * - busy_timeout: Espera hasta 15000ms antes de retornar SQLITE_BUSY ante contención o HDD lento.
 * - synchronous = NORMAL: Reduce operaciones fsync sin comprometer integridad en WAL.
 * - foreign_keys = ON: Activa verificación estricta de claves foráneas a nivel motor.
 */
export async function configurePragmas(client: PrismaClient = prisma): Promise<void> {
  await client.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
  await client.$queryRawUnsafe("PRAGMA busy_timeout = 15000;");
  await client.$queryRawUnsafe("PRAGMA synchronous = NORMAL;");
  await client.$queryRawUnsafe("PRAGMA foreign_keys = ON;");
}

export interface WaitForDatabaseOptions {
  client?: PrismaClient;
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  requireSchema?: boolean;
  ensureSchema?: () => Promise<void>;
  shouldContinue?: () => boolean;
  onRetry?: (attempt: number, error: unknown, nextDelayMs: number) => void;
  configure?: (client: PrismaClient) => Promise<void>;
}

/**
 * Espera de forma resiliente a que la base de datos SQLite esté montada, desbloqueada
 * y respondiendo antes de fallar (ideal para discos HDD lentos o arranque diferido en Docker).
 */
export async function waitForDatabase(options: WaitForDatabaseOptions = {}): Promise<void> {
  const {
    client = prisma,
    maxRetries = 40,
    initialDelayMs = 2000,
    maxDelayMs = 15000,
    requireSchema = false,
    ensureSchema,
    shouldContinue = () => true,
    onRetry,
    configure = configurePragmas,
  } = options;

  let attempt = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    if (!shouldContinue()) {
      throw new Error("Database wait aborted");
    }

    try {
      ensureDatabaseDirectory(process.env.DATABASE_URL);
      await client.$queryRawUnsafe("SELECT 1;");
      await configure(client);

      if (requireSchema) {
        let tables = await client.$queryRawUnsafe<Array<{ name: string }>>(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='games';"
        );
        if (!Array.isArray(tables) || tables.length === 0) {
          if (ensureSchema) {
            await ensureSchema();
            tables = await client.$queryRawUnsafe<Array<{ name: string }>>(
              "SELECT name FROM sqlite_master WHERE type='table' AND name='games';"
            );
          }
          if (!Array.isArray(tables) || tables.length === 0) {
            throw new Error("SQLITE_SCHEMA_NOT_READY: table 'games' does not exist yet");
          }
        }
      }

      return;
    } catch (error) {
      lastError = error;
      if (attempt >= maxRetries) {
        break;
      }

      const delayMs = Math.min(maxDelayMs, initialDelayMs * Math.pow(2, attempt));
      if (onRetry) {
        onRetry(attempt + 1, error, delayMs);
      } else {
        console.warn(
          `[Database] Database not ready (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${delayMs}ms...`,
          error instanceof Error ? error.message : String(error)
        );
      }

      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt++;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Database unavailable after ${maxRetries + 1} attempts: ${String(lastError)}`);
}

export { PrismaClient };
export * from "@prisma/client";
