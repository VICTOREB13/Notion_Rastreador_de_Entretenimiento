import type {
  ISteamClient,
  INotionSyncClient,
  IRawgClient,
  IHltbClient,
  IWikipediaClient,
  IGameRepository,
  NotionPageDelta,
  SteamOwnedGame,
} from "@repo/database";
import {
  gameRepository,
  cleanGameTitle,
  computeSimilarityRatio,
  formatLocalDate,
} from "@repo/database";
import { steamClient } from "../clients/steam.client";
import { notionClient } from "../clients/notion.client";
import { rawgClient } from "../clients/rawg.client";
import { hltbClient } from "../clients/hltb.client";
import { wikipediaClient } from "../clients/wikipedia.client";
import { broadcastEvent } from "../controllers/events.controller";
import { config } from "../config";
import { extractNotionTitle, extractNotionNumber } from "./notion-props.helper";
import {
  buildNotionUpdatePayload,
  buildNotionCreatePayload,
} from "./steam-notion-payload.helper";

export interface SteamSyncResult {
  scannedSteam: number;
  updatedNotion: number;
  createdNotion: number;
  skippedLowPlaytime: number;
  durationMs: number;
}

function currentNotionMinuteFloor(): Date {
  return new Date(Math.floor(Date.now() / 60_000) * 60_000);
}

export class SteamToNotionSyncService {
  private syncInProgress: Promise<SteamSyncResult> | null = null;
  private gameSyncQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private steam: ISteamClient = steamClient,
    private notion: INotionSyncClient = notionClient,
    private rawg: IRawgClient = rawgClient,
    private hltb: IHltbClient = hltbClient,
    private wiki: IWikipediaClient = wikipediaClient,
    private gameRepo: IGameRepository = gameRepository,
    private steamUserId: string = config.steamUserId,
    private gamesDbId: string = config.notionDatabaseIdGames,
    private rateLimitDelayMs: number = 350
  ) {}

  private async sleep(): Promise<void> {
    if (this.rateLimitDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.rateLimitDelayMs));
    }
  }

  private resolveStatusFromPayload(payloadProps: Record<string, any>, fallback: string): string {
    return (
      payloadProps["Estado"]?.status?.name ||
      payloadProps["Estado"]?.select?.name ||
      fallback ||
      "Por Jugar"
    );
  }

  private async patchNotionPage(
    pageId: string,
    payload: { properties: Record<string, any>; cover?: any; icon?: any }
  ): Promise<void> {
    if (this.notion.updatePage) {
      await this.notion.updatePage(pageId, payload);
    } else {
      await this.notion.updatePageProperties(pageId, payload.properties);
    }
  }

  /**
   * Sincroniza de forma inmediata un juego específico de SQLite hacia su página de Notion.
   * Serializado frente a syncSteamToNotion() para evitar escrituras concurrentes.
   */
  async syncGameToNotion(gameId: string): Promise<boolean> {
    if (this.syncInProgress) {
      await this.syncInProgress.catch(() => {});
    }
    const task = this.gameSyncQueue.then(() => this.executeSyncGameToNotion(gameId));
    this.gameSyncQueue = task.catch(() => {});
    return task;
  }

  private async executeSyncGameToNotion(gameId: string): Promise<boolean> {
    if (!this.gamesDbId) return false;
    const localGame = await this.gameRepo.findById(gameId);
    if (!localGame) return false;

    if (localGame.notionPageId.startsWith("steam-auto-") || !this.notion.getPage) {
      const res = await this.syncSteamToNotion();
      return res.updatedNotion > 0 || res.createdNotion > 0;
    }

    const matchedPage = await this.notion.getPage(localGame.notionPageId);
    if (!matchedPage || matchedPage.archived) {
      const res = await this.syncSteamToNotion();
      return res.updatedNotion > 0 || res.createdNotion > 0;
    }

    const syntheticSteamGame: SteamOwnedGame = {
      appId: localGame.steamAppId || 0,
      name: localGame.title,
      playtimeMinutes: Math.round((localGame.playtimeForever || 0) * 60),
    };

    const updatePayload = await buildNotionUpdatePayload({
      matchedPage,
      game: syntheticSteamGame,
      hours: localGame.playtimeForever || 0,
      localStatus: localGame.status,
      fetchHltb: (name) => this.hltb.searchDuration(name),
      fetchRawg: (name) => this.rawg.searchGame(name),
      fetchWikiUrl: (name) =>
        this.wiki.searchGameWikiUrl
          ? this.wiki.searchGameWikiUrl(name)
          : this.wiki.searchArticleUrl(name),
    });

    if (!updatePayload.needsUpdate) {
      return false;
    }

    await this.patchNotionPage(matchedPage.id, {
      properties: updatePayload.payloadProps,
      cover: updatePayload.coverPayload,
      icon: updatePayload.iconPayload,
    });

    const resolvedTitle =
      extractNotionTitle(matchedPage.properties as Record<string, any>) || localGame.title;
    await this.gameRepo.upsert({
      notionPageId: matchedPage.id,
      title: resolvedTitle,
      cleanTitle: cleanGameTitle(resolvedTitle),
      steamAppId: localGame.steamAppId ?? undefined,
      playtimeForever: Math.max(localGame.playtimeForever, updatePayload.roundedNewHours),
      playtimeNotion: updatePayload.roundedNewHours,
      hltbMain: updatePayload.hltbPrincipal ?? localGame.hltbMain ?? undefined,
      status: this.resolveStatusFromPayload(
        updatePayload.payloadProps,
        localGame.status || updatePayload.estadoActual
      ),
      platform: localGame.platform || "PC",
      lastSyncAt: currentNotionMinuteFloor(),
    });

    broadcastEvent("catalog_updated", {
      type: "games",
      updated: 1,
      created: 0,
      timestamp: new Date().toISOString(),
    });

    return true;
  }

  /**
   * Ejecuta la sincronización completa y determinista desde Steam y cambios locales hacia Notion (SSoT).
   */
  async syncSteamToNotion(): Promise<SteamSyncResult> {
    if (this.syncInProgress) {
      return this.syncInProgress;
    }
    this.syncInProgress = (async () => {
      await this.gameSyncQueue.catch(() => {});
      return this.executeFullSync();
    })().finally(() => {
      this.syncInProgress = null;
    });
    return this.syncInProgress;
  }

  private async executeFullSync(): Promise<SteamSyncResult> {
    const startMs = Date.now();
    let scannedSteam = 0;
    let updatedNotion = 0;
    let createdNotion = 0;
    let skippedLowPlaytime = 0;

    if (!this.gamesDbId) {
      console.warn("[SteamToNotionSync] No games database ID configured. Skipping.");
      return {
        scannedSteam: 0,
        updatedNotion: 0,
        createdNotion: 0,
        skippedLowPlaytime: 0,
        durationMs: Date.now() - startMs,
      };
    }

    // 1. Leer todas las páginas actuales de Notion
    const notionPages = await this.notion.fetchAllPages(this.gamesDbId);
    console.log(`[SteamToNotionSync] Leídas ${notionPages.length} páginas desde Notion`);

    // Índices auxiliares para búsqueda rápida en Notion
    const notionBySteamId = new Map<number, NotionPageDelta>();
    const notionByCleanTitle = new Map<string, NotionPageDelta>();
    const notionById = new Map<string, NotionPageDelta>();
    const allNotionRecords: Array<{ cleanTitle: string; page: NotionPageDelta }> = [];

    for (const page of notionPages) {
      if (page.archived) continue;
      notionById.set(page.id, page);
      const props = page.properties as Record<string, any>;
      const title = extractNotionTitle(props);
      const steamId = extractNotionNumber(props, ["Steam ID", "Steam App ID", "SteamId", "AppId"]);

      if (steamId) {
        notionBySteamId.set(steamId, page);
      }
      if (title) {
        const clean = cleanGameTitle(title);
        notionByCleanTitle.set(clean, page);
        allNotionRecords.push({ cleanTitle: clean, page });
      }
    }

    // 2. Obtener catálogo combinado de Steam (propios + Family Sharing)
    let steamGames: SteamOwnedGame[] = [];
    if (this.steam.getCombinedGames) {
      steamGames = await this.steam.getCombinedGames(this.steamUserId);
    } else {
      steamGames = await this.steam.getOwnedGames(this.steamUserId);
    }

    scannedSteam = steamGames.length;
    console.log(`[SteamToNotionSync] Obtenidos ${steamGames.length} juegos desde Steam`);

    const processedLocalIds = new Set<string>();
    const matchNotionPage = (
      appId: number,
      cleanTitle: string,
      localPageId?: string | null
    ): NotionPageDelta | null => {
      if (appId > 0 && notionBySteamId.has(appId)) {
        return notionBySteamId.get(appId)!;
      }
      if (notionByCleanTitle.has(cleanTitle)) {
        return notionByCleanTitle.get(cleanTitle)!;
      }
      let bestRatio = 0.9;
      let matched: NotionPageDelta | null = null;
      for (const record of allNotionRecords) {
        const ratio = computeSimilarityRatio(cleanTitle, record.cleanTitle);
        if (ratio >= bestRatio) {
          bestRatio = ratio;
          matched = record.page;
        }
      }
      if (!matched && localPageId && notionById.has(localPageId)) {
        return notionById.get(localPageId)!;
      }
      return matched;
    };

    const upsertAndPushEntry = async (
      g: SteamOwnedGame,
      hours: number,
      localGame: Awaited<ReturnType<IGameRepository["findById"]>>
    ) => {
      if (localGame) processedLocalIds.add(localGame.id);
      const steamCleanTitle = cleanGameTitle(g.name);
      const matchedPage = matchNotionPage(g.appId, steamCleanTitle, localGame?.notionPageId);

      if (matchedPage) {
        const updatePayload = await buildNotionUpdatePayload({
          matchedPage,
          game: g,
          hours,
          localStatus: localGame?.status,
          fetchHltb: (name) => this.hltb.searchDuration(name),
          fetchRawg: (name) => this.rawg.searchGame(name),
          fetchWikiUrl: (name) =>
            this.wiki.searchGameWikiUrl
              ? this.wiki.searchGameWikiUrl(name)
              : this.wiki.searchArticleUrl(name),
        });

        if (updatePayload.needsUpdate) {
          await this.patchNotionPage(matchedPage.id, {
            properties: updatePayload.payloadProps,
            cover: updatePayload.coverPayload,
            icon: updatePayload.iconPayload,
          });
          updatedNotion++;

          const resolvedTitle = extractNotionTitle(matchedPage.properties as Record<string, any>) || g.name;
          await this.gameRepo.upsert({
            notionPageId: matchedPage.id,
            title: resolvedTitle,
            cleanTitle: cleanGameTitle(resolvedTitle),
            steamAppId: g.appId > 0 ? g.appId : localGame?.steamAppId ?? undefined,
            playtimeForever: updatePayload.roundedNewHours,
            playtimeNotion: updatePayload.roundedNewHours,
            hltbMain: updatePayload.hltbPrincipal,
            status: this.resolveStatusFromPayload(
              updatePayload.payloadProps,
              localGame?.status || updatePayload.estadoActual
            ),
            platform: localGame?.platform || "PC",
            lastSyncAt: currentNotionMinuteFloor(),
          });

          await this.sleep();
        } else if (
          !localGame ||
          (g.appId > 0 && !localGame.steamAppId) ||
          localGame.notionPageId !== matchedPage.id ||
          Math.round((localGame.playtimeNotion ?? 0) * 10) !== Math.round(updatePayload.roundedNewHours * 10)
        ) {
          const resolvedTitle = extractNotionTitle(matchedPage.properties as Record<string, any>) || g.name;
          const pageEditedAt = matchedPage.lastEditedTime ? new Date(matchedPage.lastEditedTime) : null;
          await this.gameRepo.upsert({
            notionPageId: matchedPage.id,
            title: resolvedTitle,
            cleanTitle: cleanGameTitle(resolvedTitle),
            steamAppId: g.appId > 0 ? g.appId : localGame?.steamAppId ?? undefined,
            playtimeForever: Math.max(localGame?.playtimeForever ?? 0, updatePayload.roundedNewHours),
            playtimeNotion: updatePayload.roundedNewHours,
            hltbMain: updatePayload.hltbPrincipal,
            status: updatePayload.estadoActual || localGame?.status || "Por Jugar",
            platform: localGame?.platform || "PC",
            lastSyncAt:
              pageEditedAt && !Number.isNaN(pageEditedAt.getTime())
                ? pageEditedAt
                : currentNotionMinuteFloor(),
          });
        }
      } else {
        const rawgData = await this.rawg.searchGame(g.name);
        const hltbEst = await this.hltb.searchDuration(g.name);
        const wikiUrl = this.wiki.searchGameWikiUrl
          ? await this.wiki.searchGameWikiUrl(g.name)
          : await this.wiki.searchArticleUrl(g.name);

        const createPayload = buildNotionCreatePayload({
          game: g,
          hours,
          rawgData,
          hltbEst,
          wikiUrl,
          localStatus: localGame?.status,
        });

        const newPageId = await this.notion.createPage(
          this.gamesDbId,
          createPayload.newProps,
          createPayload.newCover,
          createPayload.newIcon
        );
        createdNotion++;

        await this.gameRepo.upsert({
          notionPageId: newPageId,
          title: g.name,
          cleanTitle: steamCleanTitle,
          steamAppId: g.appId > 0 ? g.appId : localGame?.steamAppId ?? undefined,
          playtimeForever: createPayload.roundedHours,
          playtimeNotion: createPayload.roundedHours,
          hltbMain: hltbEst.mainHours,
          hltbCompletionist: hltbEst.completionistHours,
          coverUrl: rawgData?.backgroundImage || localGame?.coverUrl || null,
          genres: JSON.stringify(rawgData?.genres || []),
          link: wikiUrl,
          platform: localGame?.platform || "PC",
          status: createPayload.initialStatus,
          startDate: hours > 0 ? formatLocalDate() : null,
          lastSyncAt: currentNotionMinuteFloor(),
        });

        const mockNewPage: NotionPageDelta = {
          id: newPageId,
          lastEditedTime: new Date().toISOString(),
          properties: createPayload.newProps,
          cover: createPayload.newCover,
        };
        if (g.appId > 0) notionBySteamId.set(g.appId, mockNewPage);
        notionByCleanTitle.set(steamCleanTitle, mockNewPage);
        notionById.set(newPageId, mockNewPage);
        allNotionRecords.push({ cleanTitle: steamCleanTitle, page: mockNewPage });

        await this.sleep();
      }
    };

    // 3. Procesar cada juego de Steam (fusionando horas locales si superan a Steam API)
    for (const g of steamGames) {
      const steamCleanTitle = cleanGameTitle(g.name);
      let localGame = await this.gameRepo.findBySteamAppId(g.appId);
      if (!localGame) {
        localGame = await this.gameRepo.findByCleanTitle(steamCleanTitle);
      }

      const effectiveHours = Math.max(g.playtimeMinutes / 60, localGame?.playtimeForever ?? 0);
      const hasUnsyncedLocalDelta = Boolean(
        localGame &&
          Math.round((localGame.playtimeForever || 0) * 10) >
            Math.round((localGame.playtimeNotion ?? 0) * 10)
      );
      if (effectiveHours < 0.5 && localGame?.status !== "Jugando" && !hasUnsyncedLocalDelta) {
        skippedLowPlaytime++;
        continue;
      }

      await upsertAndPushEntry(g, effectiveHours, localGame);
    }

    // 4. Reconciliar juegos locales con sesiones/horas o estado pendiente aún no sincronizado a Notion
    const { items: localGames } = await this.gameRepo.list({ all: true });
    for (const localGame of localGames) {
      if (processedLocalIds.has(localGame.id)) continue;

      const roundedLocal = Math.round((localGame.playtimeForever || 0) * 10) / 10;
      const roundedNotion = Math.round((localGame.playtimeNotion ?? 0) * 10) / 10;
      const isPending =
        localGame.notionPageId.startsWith("steam-auto-") ||
        roundedLocal > roundedNotion ||
        localGame.status === "Jugando";

      if (!isPending) continue;
      if (localGame.playtimeForever < 0.5 && localGame.status !== "Jugando") continue;

      const syntheticGame: SteamOwnedGame = {
        appId: localGame.steamAppId || 0,
        name: localGame.title,
        playtimeMinutes: Math.round((localGame.playtimeForever || 0) * 60),
      };
      await upsertAndPushEntry(syntheticGame, localGame.playtimeForever || 0, localGame);
    }

    const durationMs = Date.now() - startMs;
    console.log(
      `[SteamToNotionSync] Sincronización completada en ${durationMs}ms: ${updatedNotion} actualizados, ${createdNotion} creados, ${skippedLowPlaytime} omitidos (<0.5h).`
    );

    // 4. Notificar a clientes web vía Server-Sent Events si hubo cambios o sync
    broadcastEvent("catalog_updated", {
      type: "games",
      updated: updatedNotion,
      created: createdNotion,
      timestamp: new Date().toISOString(),
    });

    return {
      scannedSteam,
      updatedNotion,
      createdNotion,
      skippedLowPlaytime,
      durationMs,
    };
  }
}

export const steamToNotionSyncService = new SteamToNotionSyncService();
