import { describe, test, expect } from "bun:test";
import {
  DATE_RANGE_OPTIONS,
  filterAndSortCatalogItems,
  getItemYears,
  isYearInDateRange,
  matchesDateRange,
} from "../src/components/catalog/catalogFilters";
import type { GameItem, MovieItem } from "../src/lib/types";

const baseDates = { lastSyncAt: null, createdAt: "2024-01-01", updatedAt: "2024-01-01" };

const games: GameItem[] = [
  {
    ...baseDates,
    id: "g1",
    notionPageId: "n1",
    title: "Elden Ring",
    cleanTitle: "elden ring",
    genres: ["RPG", "Acción"],
    status: "Jugado",
    steamAppId: 1245620,
    playtimeForever: 120.5,
    playtimeNotion: 120,
    hltbMain: 60,
    hltbCompletionist: 130,
    coverUrl: null,
    link: null,
    platform: "PC (Steam)",
    startDate: "2024-01-10",
    completionDate: "2024-04-20",
    rating: 5,
    summary: "Diseño de mundo inoxidable",
  },
  {
    ...baseDates,
    id: "g2",
    notionPageId: "n2",
    title: "Hollow Knight",
    cleanTitle: "hollow knight",
    genres: ["Metroidvania"],
    status: "En Progreso",
    steamAppId: 367520,
    playtimeForever: 25,
    playtimeNotion: 25,
    hltbMain: 27,
    hltbCompletionist: 60,
    coverUrl: null,
    link: null,
    platform: "PC (Steam)",
    startDate: null,
    completedAt: "2025-09-01",
    rating: 0,
    userNotes: "Combate preciso",
  },
];

const movies: MovieItem[] = [
  {
    ...baseDates,
    id: "m1",
    notionPageId: "nm1",
    title: "Blade Runner 2049",
    cleanTitle: "blade runner 2049",
    genres: ["Sci-Fi"],
    status: "Completada",
    tmdbId: 335984,
    posterUrl: null,
    overview: "Replicantes",
    wikiUrl: null,
    year: 2017,
    completionDate: "2025-11-15",
    rating: 4.5,
    personalSummary: "Fotografía inolvidable",
  },
];

describe("apps/web catalogFilters", () => {
  test("DATE_RANGE_OPTIONS and range boundary helpers", () => {
    expect(DATE_RANGE_OPTIONS.map((o) => o.value)).toEqual([
      "ALL",
      "2026",
      "2025",
      "2024",
      "2020-2023",
      "2010-2019",
      "CLASSIC",
    ]);
    expect(getItemYears({ year: 2017, completionDate: "15/05/2024" })).toEqual([2017, 2024]);
    expect(isYearInDateRange(0, "CLASSIC")).toBe(false);
    expect(isYearInDateRange(NaN, "CLASSIC")).toBe(false);
    expect(isYearInDateRange(1999, "CLASSIC")).toBe(true);
    expect(matchesDateRange(movies[0], "2010-2019")).toBe(true);
    expect(matchesDateRange(movies[0], "2025")).toBe(true);
    expect(matchesDateRange(movies[0], "2026")).toBe(false);
  });

  test("filters across category ALL, status aliases, and personal reviews", () => {
    const all = filterAndSortCatalogItems({
      category: "ALL",
      status: "ALL",
      search: "",
      sortBy: "alphabetical",
      selectedGenre: null,
      dateRange: "ALL",
      games,
      movies,
    });
    expect(all.map((i) => i.data.id)).toEqual(["m1", "g1", "g2"]);

    const completed = filterAndSortCatalogItems({
      category: "ALL",
      status: "COMPLETED",
      search: "",
      sortBy: "completion",
      selectedGenre: null,
      dateRange: "ALL",
      games,
      movies,
    });
    expect(completed.map((i) => i.data.id)).toEqual(["m1", "g1"]);

    const playing = filterAndSortCatalogItems({
      category: "ALL",
      status: "PLAYING",
      search: "",
      sortBy: "recent",
      selectedGenre: null,
      dateRange: "ALL",
      games,
      movies,
    });
    expect(playing.map((i) => i.data.id)).toEqual(["g2"]);

    expect(
      filterAndSortCatalogItems({
        category: "ALL",
        status: "ALL",
        search: "inoxidable",
        sortBy: "recent",
        selectedGenre: null,
        dateRange: "ALL",
        games,
        movies,
      }).map((i) => i.data.id)
    ).toEqual(["g1"]);

    expect(
      filterAndSortCatalogItems({
        category: "ALL",
        status: "ALL",
        search: "Combate",
        sortBy: "recent",
        selectedGenre: null,
        dateRange: "ALL",
        games,
        movies,
      }).map((i) => i.data.id)
    ).toEqual(["g2"]);

    expect(
      filterAndSortCatalogItems({
        category: "ALL",
        status: "ALL",
        search: "inolvidable",
        sortBy: "recent",
        selectedGenre: null,
        dateRange: "ALL",
        games,
        movies,
      }).map((i) => i.data.id)
    ).toEqual(["m1"]);
  });

  test("sorts by completion date, rating (preserving 0 over null), and playtime", () => {
    expect(
      filterAndSortCatalogItems({
        category: "ALL",
        status: "ALL",
        search: "",
        sortBy: "completion",
        selectedGenre: null,
        dateRange: "ALL",
        games,
        movies,
      }).map((i) => i.data.id)
    ).toEqual(["m1", "g2", "g1"]);

    expect(
      filterAndSortCatalogItems({
        category: "ALL",
        status: "ALL",
        search: "",
        sortBy: "rating",
        selectedGenre: null,
        dateRange: "ALL",
        games,
        movies,
      }).map((i) => i.data.id)
    ).toEqual(["g1", "m1", "g2"]);

    expect(
      filterAndSortCatalogItems({
        category: "GAMES",
        status: "ALL",
        search: "",
        sortBy: "playtime",
        selectedGenre: null,
        dateRange: "ALL",
        games,
        movies,
      }).map((i) => i.data.id)
    ).toEqual(["g1", "g2"]);
  });
});
