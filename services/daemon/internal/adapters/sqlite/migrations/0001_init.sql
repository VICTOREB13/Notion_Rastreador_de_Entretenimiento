CREATE TABLE IF NOT EXISTS "games" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "notionPageId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "cleanTitle" TEXT NOT NULL,
    "steamAppId" INTEGER,
    "playtimeForever" REAL NOT NULL DEFAULT 0.0,
    "playtimeNotion" REAL NOT NULL DEFAULT 0.0,
    "hltbMain" REAL,
    "hltbCompletionist" REAL,
    "coverUrl" TEXT,
    "coverExpiryAt" TEXT,
    "coverLocalPath" TEXT,
    "pendingPush" INTEGER NOT NULL DEFAULT 0,
    "genres" TEXT NOT NULL DEFAULT '[]',
    "notionGenres" TEXT NOT NULL DEFAULT '[]',
    "rating" REAL,
    "completedAt" TEXT,
    "completionDate" TEXT,
    "userNotes" TEXT,
    "personalSummary" TEXT,
    "summary" TEXT,
    "link" TEXT,
    "platform" TEXT NOT NULL DEFAULT 'PC',
    "status" TEXT NOT NULL DEFAULT 'Por Jugar',
    "startDate" TEXT,
    "lastSyncAt" INTEGER,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "movies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "notionPageId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "cleanTitle" TEXT NOT NULL,
    "tmdbId" INTEGER,
    "posterUrl" TEXT,
    "coverExpiryAt" TEXT,
    "coverLocalPath" TEXT,
    "pendingPush" INTEGER NOT NULL DEFAULT 0,
    "overview" TEXT,
    "genres" TEXT NOT NULL DEFAULT '[]',
    "wikiUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Por Ver',
    "year" INTEGER,
    "completionDate" TEXT,
    "rating" REAL,
    "summary" TEXT,
    "lastSyncAt" INTEGER,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "game_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gameId" TEXT NOT NULL,
    "steamAppId" INTEGER,
    "startedAt" INTEGER NOT NULL,
    "endedAt" INTEGER,
    "durationMinutes" INTEGER NOT NULL DEFAULT 0,
    "isLive" INTEGER NOT NULL DEFAULT 0,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL,
    CONSTRAINT "game_sessions_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "daily_playtime" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL,
    CONSTRAINT "daily_playtime_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "ai_enrichments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "vibeTags" TEXT NOT NULL DEFAULT '[]',
    "personalizedPitch" TEXT NOT NULL,
    "thematicTropes" TEXT NOT NULL DEFAULT '[]',
    "completionEstimateWeeks" REAL,
    "provider" TEXT NOT NULL DEFAULT 'gemini',
    "modelUsed" TEXT NOT NULL,
    "rawResponse" TEXT,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "ai_settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "activeProvider" TEXT NOT NULL DEFAULT 'gemini',
    "geminiApiKey" TEXT,
    "deepseekApiKey" TEXT,
    "groqApiKey" TEXT,
    "ollamaBaseUrl" TEXT DEFAULT 'http://localhost:11434',
    "selectedModel" TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
    "temperature" REAL NOT NULL DEFAULT 0.35,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "games_notionPageId_key" ON "games"("notionPageId");
CREATE INDEX IF NOT EXISTS "games_status_cleanTitle_idx" ON "games"("status", "cleanTitle");
CREATE INDEX IF NOT EXISTS "games_steamAppId_idx" ON "games"("steamAppId");
CREATE INDEX IF NOT EXISTS "games_notionPageId_idx" ON "games"("notionPageId");

CREATE UNIQUE INDEX IF NOT EXISTS "movies_notionPageId_key" ON "movies"("notionPageId");
CREATE INDEX IF NOT EXISTS "movies_status_cleanTitle_idx" ON "movies"("status", "cleanTitle");
CREATE INDEX IF NOT EXISTS "movies_tmdbId_idx" ON "movies"("tmdbId");
CREATE INDEX IF NOT EXISTS "movies_notionPageId_idx" ON "movies"("notionPageId");

CREATE INDEX IF NOT EXISTS "game_sessions_gameId_startedAt_idx" ON "game_sessions"("gameId", "startedAt");
CREATE INDEX IF NOT EXISTS "game_sessions_isLive_idx" ON "game_sessions"("isLive");

CREATE INDEX IF NOT EXISTS "daily_playtime_date_idx" ON "daily_playtime"("date");
CREATE UNIQUE INDEX IF NOT EXISTS "daily_playtime_date_gameId_key" ON "daily_playtime"("date", "gameId");

CREATE INDEX IF NOT EXISTS "ai_enrichments_targetType_idx" ON "ai_enrichments"("targetType");
CREATE UNIQUE INDEX IF NOT EXISTS "ai_enrichments_targetType_targetId_key" ON "ai_enrichments"("targetType", "targetId");
