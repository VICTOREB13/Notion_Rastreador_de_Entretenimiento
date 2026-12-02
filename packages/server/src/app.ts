import { Hono } from "hono";
import { cors } from "hono/cors";
import { prisma } from "@repo/database";
import { structuredLogger } from "./middlewares/logger.middleware";
import { errorHandler } from "./middlewares/error.middleware";
import { gamesController } from "./controllers/games.controller";
import { moviesController } from "./controllers/movies.controller";
import { liveController } from "./controllers/live.controller";
import { settingsController } from "./controllers/settings.controller";
import { analyticsController } from "./controllers/analytics.controller";
import { eventsController } from "./controllers/events.controller";
import { syncController } from "./controllers/sync.controller";
import { enrichController } from "./controllers/enrich.controller";
import { backupController } from "./controllers/backup.controller";

/**
 * Estado de disponibilidad de la base de datos SQLite durante el arranque resiliente.
 * Inicia en `true` para ejecuciones directas en tests; `index.ts` lo marca en `false`
 * hasta completar `waitForDatabase({ requireSchema: true })`.
 */
let databaseReady = true;

export function setDatabaseReady(ready: boolean): void {
  databaseReady = ready;
}

export function isDatabaseReady(): boolean {
  return databaseReady;
}

/**
 * Aplicación principal Hono que expone el contrato maestro AppType
 * para su consumo de extremo a extremo mediante Hono RPC (hc<AppType>).
 */
export const app = new Hono()
  .use("*", cors())
  .use("*", structuredLogger())
  .onError(errorHandler)
  .get("/healthz", async (c) => {
    if (!databaseReady) {
      return c.json(
        {
          status: "waiting_for_db",
          dbReady: false,
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
        },
        503
      );
    }

    try {
      const tables = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='games';"
      );
      if (!Array.isArray(tables) || tables.length === 0) {
        return c.json(
          {
            status: "waiting_for_db",
            dbReady: false,
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
          },
          503
        );
      }

      return c.json({
        status: "ok",
        dbReady: true,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      });
    } catch {
      return c.json(
        {
          status: "waiting_for_db",
          dbReady: false,
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
        },
        503
      );
    }
  })
  .use("/api/*", async (c, next) => {
    if (!databaseReady) {
      return c.json(
        {
          success: false,
          status: "waiting_for_db",
          error: "Base de datos SQLite iniciándose, reintente en unos segundos.",
        },
        503
      );
    }
    return next();
  })
  .basePath("/api")
  .route("/games", gamesController)
  .route("/movies", moviesController)
  .route("/live", liveController)
  .route("/settings", settingsController)
  .route("/analytics", analyticsController)
  .route("/events", eventsController)
  .route("/sync", syncController)
  .route("/enrich", enrichController)
  .route("/backup", backupController);

export type AppType = typeof app;
