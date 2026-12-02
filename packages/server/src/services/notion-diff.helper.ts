import type { IGameRepository, IMovieRepository } from "@repo/database";

type ExistingGame = NonNullable<Awaited<ReturnType<IGameRepository["findByNotionPageId"]>>>;
type ExistingMovie = NonNullable<Awaited<ReturnType<IMovieRepository["findByNotionPageId"]>>>;

export function isSameMinuteOrNear(notionEditTime: number, localSyncTime: number): boolean {
  if (localSyncTime <= 0 || Number.isNaN(notionEditTime)) return false;
  return (
    Math.floor(notionEditTime / 60_000) === Math.floor(localSyncTime / 60_000) ||
    (localSyncTime > notionEditTime && localSyncTime - notionEditTime < 60_000)
  );
}

export function hasGameNotionDiff(
  existing: ExistingGame,
  incoming: {
    title: string;
    steamAppId: number | null;
    playtimeNotion: number;
    hltbMain: number | null;
    hltbCompletionist: number | null;
    coverUrl: string | null;
    genres: string[];
    link: string | null;
    platform: string;
    status: string;
    startDate: string | null;
    completionDate: string | null;
    rating: number | null;
    summary: string | null;
  }
): boolean {
  if (existing.title !== incoming.title) return true;
  if (existing.status !== incoming.status) return true;
  if (existing.platform !== incoming.platform) return true;
  if (Math.round((existing.playtimeNotion ?? 0) * 10) !== Math.round(incoming.playtimeNotion * 10)) return true;
  if (incoming.steamAppId !== null && existing.steamAppId !== incoming.steamAppId) return true;
  if (incoming.hltbMain !== null && existing.hltbMain !== incoming.hltbMain) return true;
  if (incoming.hltbCompletionist !== null && existing.hltbCompletionist !== incoming.hltbCompletionist) return true;
  if (incoming.coverUrl !== null && existing.coverUrl !== incoming.coverUrl) return true;
  if (incoming.link !== null && existing.link !== incoming.link) return true;
  if (incoming.startDate !== null && existing.startDate !== incoming.startDate) return true;
  if (incoming.completionDate !== null && existing.completionDate !== incoming.completionDate) return true;
  if (incoming.rating !== null && existing.rating !== incoming.rating) return true;
  if (incoming.summary !== null && existing.summary !== incoming.summary) return true;
  if (incoming.genres.length > 0 && existing.genres !== JSON.stringify(incoming.genres)) return true;
  return false;
}

export function hasMovieNotionDiff(
  existing: ExistingMovie,
  incoming: {
    title: string;
    posterUrl: string | null;
    overview: string | null;
    genres: string[];
    wikiUrl: string | null;
    status: string;
    year: number | null;
    completionDate: string | null;
    rating: number | null;
    summary: string | null;
  }
): boolean {
  if (existing.title !== incoming.title) return true;
  if (existing.status !== incoming.status) return true;
  if (incoming.year !== null && existing.year !== incoming.year) return true;
  if (incoming.posterUrl !== null && existing.posterUrl !== incoming.posterUrl) return true;
  if (incoming.overview !== null && existing.overview !== incoming.overview) return true;
  if (incoming.wikiUrl !== null && existing.wikiUrl !== incoming.wikiUrl) return true;
  if (incoming.completionDate !== null && existing.completionDate !== incoming.completionDate) return true;
  if (incoming.rating !== null && existing.rating !== incoming.rating) return true;
  if (incoming.summary !== null && existing.summary !== incoming.summary) return true;
  if (incoming.genres.length > 0 && existing.genres !== JSON.stringify(incoming.genres)) return true;
  return false;
}
