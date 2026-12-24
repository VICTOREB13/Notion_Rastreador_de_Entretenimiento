import type { SelectOption } from "@/components/ui/CustomSelect";
import type { GameItem, MovieItem } from "@/lib/types";
import { getPersonalReview } from "@/lib/utils";

export type CategoryFilter = "ALL" | "GAMES" | "MOVIES";
export type StatusFilter = "ALL" | "PLAYING" | "TODO" | "COMPLETED";
export type SortOption = "recent" | "completion" | "playtime" | "rating" | "alphabetical";
export type DateRangeFilter =
  | "ALL"
  | "2026"
  | "2025"
  | "2024"
  | "2020-2023"
  | "2010-2019"
  | "CLASSIC";

export type GenreEntry = string | { name: string; count?: number };

export type CombinedCatalogItem =
  | { type: "GAME"; data: GameItem }
  | { type: "MOVIE"; data: MovieItem };

export const DATE_RANGE_OPTIONS: SelectOption<DateRangeFilter>[] = [
  { value: "ALL", label: "Cualquier año" },
  { value: "2026", label: "2026", description: "Lanzamientos o actividad 2026" },
  { value: "2025", label: "2025", description: "Lanzamientos o actividad 2025" },
  { value: "2024", label: "2024", description: "Lanzamientos o actividad 2024" },
  { value: "2020-2023", label: "2020 - 2023", description: "Años 2020 a 2023" },
  { value: "2010-2019", label: "2010 - 2019", description: "Década 2010-2019" },
  { value: "CLASSIC", label: "Clásicos (<2010)", description: "Títulos previos a 2010" },
];

export function getItemYears(item: {
  year?: number | string | null;
  releaseYear?: number | string | null;
  completionDate?: string | null;
  completedAt?: string | null;
  lastPlayedAt?: string | null;
  startDate?: string | null;
  createdAt?: string | Date | null;
}): number[] {
  const years = new Set<number>();

  const extractYear = (val: number | string | Date | null | undefined): number | null => {
    if (val === null || val === undefined) return null;
    if (typeof val === "number" && !isNaN(val)) {
      if (val > 1800 && val < 2100) return Math.floor(val);
      return null;
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      const y = val.getFullYear();
      if (y > 1800 && y < 2100) return y;
      return null;
    }
    if (typeof val === "string") {
      const trimmed = val.trim();
      const match = trimmed.match(/^(\d{4})/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > 1800 && num < 2100) return num;
      }
      const dmy = trimmed.match(/^\d{1,2}\/\d{1,2}\/(\d{4})/);
      if (dmy) {
        const num = parseInt(dmy[1], 10);
        if (num > 1800 && num < 2100) return num;
      }
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        if (y > 1800 && y < 2100) return y;
      }
    }
    return null;
  };

  const relYear = extractYear(item.year) ?? extractYear(item.releaseYear);
  if (relYear) years.add(relYear);
  const compYear = extractYear(item.completionDate) || extractYear(item.completedAt);
  if (compYear) years.add(compYear);
  const startYear = extractYear(item.startDate);
  if (startYear) years.add(startYear);
  const playedYear = extractYear(item.lastPlayedAt);
  if (playedYear) years.add(playedYear);
  if (years.size === 0) {
    const createdYear = extractYear(item.createdAt);
    if (createdYear) years.add(createdYear);
  }

  return Array.from(years);
}

export function isYearInDateRange(year: number, range: DateRangeFilter): boolean {
  if (typeof year !== "number" || isNaN(year) || year < 1800) return false;
  switch (range) {
    case "ALL": return true;
    case "2026": return year === 2026;
    case "2025": return year === 2025;
    case "2024": return year === 2024;
    case "2020-2023": return year >= 2020 && year <= 2023;
    case "2010-2019": return year >= 2010 && year <= 2019;
    case "CLASSIC": return year < 2010;
    default: return true;
  }
}

export function matchesDateRange(
  item: {
    year?: number | string | null;
    releaseYear?: number | string | null;
    completionDate?: string | null;
    completedAt?: string | null;
    lastPlayedAt?: string | null;
    startDate?: string | null;
    createdAt?: string | Date | null;
  },
  range?: DateRangeFilter | null
): boolean {
  if (!range || range === "ALL") return true;
  const years = getItemYears(item);
  if (years.length === 0) return false;
  return years.some((y) => isYearInDateRange(y, range));
}

function parseTimestamp(dateStr?: string | Date | null): number {
  if (!dateStr) return 0;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? 0 : dateStr.getTime();
  const trimmed = dateStr.trim();
  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const dt = Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return isNaN(dt) ? 0 : dt;
  }
  const parsed = new Date(trimmed).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

export function getCompletionTimestamp(item: {
  completionDate?: string | null;
  completedAt?: string | null;
}): number {
  return parseTimestamp(item.completionDate ?? item.completedAt);
}

function matchesSearchText(item: GameItem | MovieItem, query: string): boolean {
  if (!query) return true;
  const review = getPersonalReview(item).toLowerCase();
  const matchTitle = item.title.toLowerCase().includes(query);
  const matchReview = review.includes(query);
  const matchGenres = item.genres?.some((g) => g.toLowerCase().includes(query));
  const matchVibe = item.aiEnrichment?.vibeTags?.some((v) => v.toLowerCase().includes(query));
  const matchPitch = item.aiEnrichment?.personalizedPitch?.toLowerCase().includes(query);
  if ("platform" in item) {
    const matchPlatform = item.platform?.toLowerCase().includes(query);
    return Boolean(matchTitle || matchReview || matchPlatform || matchGenres || matchVibe || matchPitch);
  }
  const matchYear = item.year ? String(item.year).includes(query) : false;
  const matchOverview = item.overview?.toLowerCase().includes(query);
  return Boolean(matchTitle || matchReview || matchYear || matchGenres || matchOverview || matchVibe || matchPitch);
}

export function filterAndSortCatalogItems(params: {
  category: CategoryFilter;
  status: StatusFilter;
  search: string;
  sortBy: SortOption;
  selectedGenre: string | null;
  dateRange: DateRangeFilter;
  games: GameItem[];
  movies: MovieItem[];
}): CombinedCatalogItem[] {
  const query = params.search.trim().toLowerCase();
  const genreQuery = params.selectedGenre?.trim().toLowerCase();

  const filteredGames = params.category === "MOVIES" ? [] : params.games.filter((g) => {
    if (!matchesSearchText(g, query)) return false;
    if (genreQuery && !g.genres?.some((genre) => genre.toLowerCase() === genreQuery)) return false;
    if (params.dateRange !== "ALL" && !matchesDateRange(g, params.dateRange)) return false;
    if (params.status === "PLAYING" && g.status !== "Jugando" && g.status !== "En Progreso") return false;
    if (params.status === "TODO" && g.status !== "Por Jugar" && g.status !== "Pendiente") return false;
    if (params.status === "COMPLETED" && g.status !== "Jugado" && g.status !== "Completado") return false;
    return true;
  });

  const filteredMovies = params.category === "GAMES" ? [] : params.movies.filter((m) => {
    if (!matchesSearchText(m, query)) return false;
    if (genreQuery && !m.genres?.some((genre) => genre.toLowerCase() === genreQuery)) return false;
    if (params.dateRange !== "ALL" && !matchesDateRange(m, params.dateRange)) return false;
    if (params.status === "PLAYING" && m.status !== "Viendo" && m.status !== "En Progreso") return false;
    if (params.status === "TODO" && m.status !== "Por Ver" && m.status !== "Pendiente") return false;
    if (
      params.status === "COMPLETED" &&
      m.status !== "Vista" &&
      m.status !== "Visto" &&
      m.status !== "Completada" &&
      m.status !== "Completado"
    ) return false;
    return true;
  });

  const combined: CombinedCatalogItem[] = [
    ...filteredGames.map((data): CombinedCatalogItem => ({ type: "GAME", data })),
    ...filteredMovies.map((data): CombinedCatalogItem => ({ type: "MOVIE", data })),
  ];

  const getRecentTimestamp = (item: GameItem | MovieItem): number => {
    const isPlaying = item.status === "Jugando" || item.status === "Viendo";
    const time = parseTimestamp(
      item.lastPlayedAt ||
      item.completedAt ||
      item.completionDate ||
      item.lastSyncAt ||
      item.updatedAt ||
      item.createdAt
    );
    return isPlaying && time === 0 ? Date.now() : time;
  };

  return combined.sort((a, b) => {
    const tie = () => a.data.title.localeCompare(b.data.title, "es", { sensitivity: "base" });
    switch (params.sortBy) {
      case "recent": {
        const diff = getRecentTimestamp(b.data) - getRecentTimestamp(a.data);
        return diff !== 0 ? diff : tie();
      }
      case "completion": {
        const diff = getCompletionTimestamp(b.data) - getCompletionTimestamp(a.data);
        return diff !== 0 ? diff : tie();
      }
      case "playtime": {
        const ptA = "playtimeForever" in a.data ? (a.data.playtimeForever || 0) : 0;
        const ptB = "playtimeForever" in b.data ? (b.data.playtimeForever || 0) : 0;
        return ptB !== ptA ? ptB - ptA : tie();
      }
      case "rating": {
        const rA = typeof a.data.rating === "number" ? a.data.rating : -1;
        const rB = typeof b.data.rating === "number" ? b.data.rating : -1;
        return rB !== rA ? rB - rA : tie();
      }
      case "alphabetical":
      default:
        return tie();
    }
  });
}
