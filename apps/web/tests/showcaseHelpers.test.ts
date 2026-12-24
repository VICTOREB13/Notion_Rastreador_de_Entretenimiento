import { describe, test, expect } from "bun:test";
import {
  collectAvailableGenres,
  mapStatusToApiParams,
  selectFeaturedItem,
} from "../src/components/showcase/showcaseHelpers";
import type { GameItem, MovieItem } from "../src/lib/types";

const base = { lastSyncAt: null, createdAt: "2024-01-01", updatedAt: "2024-01-01" };

const sampleGames: GameItem[] = [
  {
    ...base,
    id: "g1",
    notionPageId: "ng1",
    title: "Hades",
    cleanTitle: "hades",
    genres: ["Acción", "Roguelike"],
    status: "Jugado",
    steamAppId: 1145360,
    playtimeForever: 40,
    playtimeNotion: 40,
    hltbMain: 22,
    hltbCompletionist: 90,
    coverUrl: null,
    link: null,
    platform: "PC",
    startDate: null,
    rating: 4.5,
  },
  {
    ...base,
    id: "g2",
    notionPageId: "ng2",
    title: "Control",
    cleanTitle: "control",
    genres: ["Acción", "Sci-Fi"],
    status: "Jugando",
    steamAppId: 870780,
    playtimeForever: 8,
    playtimeNotion: 8,
    hltbMain: 12,
    hltbCompletionist: 25,
    coverUrl: null,
    link: null,
    platform: "PC",
    startDate: null,
    rating: 4,
  },
];

const sampleMovies: MovieItem[] = [
  {
    ...base,
    id: "m1",
    notionPageId: "nm1",
    title: "Dune",
    cleanTitle: "dune",
    genres: ["Sci-Fi"],
    status: "Vista",
    tmdbId: 438631,
    posterUrl: null,
    overview: "Arrakis",
    wikiUrl: null,
    year: 2021,
    rating: 5,
    aiEnrichment: {
      vibeTags: ["Épico"],
      personalizedPitch: "Ciencia ficción a gran escala.",
      thematicTropes: ["Destino"],
    },
  },
];

describe("apps/web showcaseHelpers", () => {
  test("mapStatusToApiParams maps UI statuses to Spanish API values", () => {
    expect(mapStatusToApiParams("ALL")).toEqual({ gameStatus: undefined, movieStatus: undefined });
    expect(mapStatusToApiParams("PLAYING")).toEqual({ gameStatus: "Jugando", movieStatus: "Viendo" });
    expect(mapStatusToApiParams("TODO")).toEqual({ gameStatus: "Por Jugar", movieStatus: "Por Ver" });
    expect(mapStatusToApiParams("COMPLETED")).toEqual({ gameStatus: "Jugado", movieStatus: "Vista" });
  });

  test("collectAvailableGenres aggregates and sorts counts per active category", () => {
    expect(collectAvailableGenres("ALL", sampleGames, sampleMovies)).toEqual([
      { name: "Acción", count: 2 },
      { name: "Sci-Fi", count: 2 },
      { name: "Roguelike", count: 1 },
    ]);
    expect(collectAvailableGenres("MOVIES", sampleGames, sampleMovies)).toEqual([
      { name: "Sci-Fi", count: 1 },
    ]);
  });

  test("selectFeaturedItem prioritizes in-progress items, then AI-enriched, then top-rated", () => {
    expect(selectFeaturedItem("ALL", sampleGames, sampleMovies)?.item.id).toBe("g2");
    expect(selectFeaturedItem("GAMES", sampleGames, sampleMovies)?.item.id).toBe("g2");
    expect(selectFeaturedItem("MOVIES", sampleGames, sampleMovies)?.item.id).toBe("m1");
    expect(selectFeaturedItem("ALL", [sampleGames[0]], sampleMovies)?.item.id).toBe("m1");
    expect(selectFeaturedItem("ALL", [], [])).toBeNull();
  });
});
