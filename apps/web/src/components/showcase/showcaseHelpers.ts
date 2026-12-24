import type { GameItem, MovieItem } from "@/lib/types";
import type { CategoryFilter, StatusFilter } from "@/components/catalog/CatalogHeader";

export function mapStatusToApiParams(status: StatusFilter): {
  gameStatus?: string;
  movieStatus?: string;
} {
  const gameMap: Record<string, string> = {
    PLAYING: "Jugando",
    TODO: "Por Jugar",
    COMPLETED: "Jugado",
  };
  const movieMap: Record<string, string> = {
    PLAYING: "Viendo",
    TODO: "Por Ver",
    COMPLETED: "Vista",
  };
  return {
    gameStatus: gameMap[status],
    movieStatus: movieMap[status],
  };
}

export function collectAvailableGenres(
  category: CategoryFilter,
  games: GameItem[],
  movies: MovieItem[]
): Array<{ name: string; count: number }> {
  const genreMap = new Map<string, number>();
  const sourceItems =
    category === "GAMES"
      ? games
      : category === "MOVIES"
      ? movies
      : [...games, ...movies];

  sourceItems.forEach((item) => {
    (item.genres || []).forEach((g) => {
      const clean = g.trim();
      if (clean) {
        genreMap.set(clean, (genreMap.get(clean) || 0) + 1);
      }
    });
  });

  return Array.from(genreMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
    .map(([name, count]) => ({ name, count }));
}

export function selectFeaturedItem(
  category: CategoryFilter,
  games: GameItem[],
  movies: MovieItem[]
): { item: GameItem | MovieItem; type: "GAME" | "MOVIE" } | null {
  if (category === "MOVIES") {
    const movie =
      movies.find((m) => m.status === "Viendo") ||
      movies.find((m) => m.aiEnrichment) ||
      movies.find((m) => (m.rating ?? -1) >= 4) ||
      movies[0] ||
      null;
    return movie ? { item: movie, type: "MOVIE" } : null;
  }

  if (category === "GAMES") {
    const game =
      games.find((g) => g.status === "Jugando") ||
      games.find((g) => g.aiEnrichment) ||
      games.find((g) => (g.rating ?? -1) >= 4) ||
      games[0] ||
      null;
    return game ? { item: game, type: "GAME" } : null;
  }

  const playingGame = games.find((g) => g.status === "Jugando");
  if (playingGame) return { item: playingGame, type: "GAME" };

  const watchingMovie = movies.find((m) => m.status === "Viendo");
  if (watchingMovie) return { item: watchingMovie, type: "MOVIE" };

  const enrichedGame = games.find((g) => g.aiEnrichment);
  if (enrichedGame) return { item: enrichedGame, type: "GAME" };

  const enrichedMovie = movies.find((m) => m.aiEnrichment);
  if (enrichedMovie) return { item: enrichedMovie, type: "MOVIE" };

  const topRatedGame = games.toSorted((a, b) => (b.rating ?? -1) - (a.rating ?? -1))[0];
  const topRatedMovie = movies.toSorted((a, b) => (b.rating ?? -1) - (a.rating ?? -1))[0];
  if (topRatedGame && (topRatedGame.rating ?? -1) >= (topRatedMovie?.rating ?? -1)) {
    return { item: topRatedGame, type: "GAME" };
  }
  if (topRatedMovie) return { item: topRatedMovie, type: "MOVIE" };

  if (games[0]) return { item: games[0], type: "GAME" };
  if (movies[0]) return { item: movies[0], type: "MOVIE" };
  return null;
}
