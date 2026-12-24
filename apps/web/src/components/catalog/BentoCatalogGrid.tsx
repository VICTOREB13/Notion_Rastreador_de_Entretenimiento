"use client";

import React, { useMemo, useState, useEffect } from "react";
import { Gamepad2, Film, ChevronDown } from "lucide-react";
import { GameCard } from "./GameCard";
import { MovieCard } from "./MovieCard";
import { BentoCatalogSkeleton } from "./BentoCatalogSkeleton";
import {
  filterAndSortCatalogItems,
  type CategoryFilter,
  type StatusFilter,
  type SortOption,
  type DateRangeFilter,
} from "./catalogFilters";
import { cn } from "@/lib/utils";
import type { GameItem, MovieItem } from "@/lib/types";

export interface BentoCatalogGridProps {
  category: CategoryFilter;
  status: StatusFilter;
  search: string;
  sortBy?: SortOption;
  selectedGenre?: string | null;
  dateRange?: DateRangeFilter;
  games: GameItem[];
  movies: MovieItem[];
  isLoading?: boolean;
  onSelectGame: (game: GameItem) => void;
  onSelectMovie: (movie: MovieItem) => void;
  onClearSearch?: () => void;
  onClearGenre?: () => void;
  onClearDateRange?: () => void;
  onResetFilters?: () => void;
  className?: string;
}

const ITEMS_PER_PAGE = 12;

export function BentoCatalogGrid({
  category,
  status,
  search,
  sortBy = "recent",
  selectedGenre = null,
  dateRange = "ALL",
  games,
  movies,
  isLoading = false,
  onSelectGame,
  onSelectMovie,
  onClearSearch,
  onClearGenre,
  onClearDateRange,
  onResetFilters,
  className,
}: BentoCatalogGridProps) {
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);

  useEffect(() => {
    setVisibleCount(ITEMS_PER_PAGE);
  }, [category, status, search, sortBy, selectedGenre, dateRange]);

  const combinedItems = useMemo(
    () =>
      filterAndSortCatalogItems({
        category,
        status,
        search,
        sortBy,
        selectedGenre,
        dateRange,
        games,
        movies,
      }),
    [category, status, search, sortBy, selectedGenre, dateRange, games, movies]
  );

  const visibleItems = combinedItems.slice(0, visibleCount);
  const hasMore = visibleCount < combinedItems.length;

  if (isLoading) {
    return <BentoCatalogSkeleton count={ITEMS_PER_PAGE} category={category} />;
  }

  if (combinedItems.length === 0) {
    const hasFilters = Boolean(search || selectedGenre || dateRange !== "ALL" || status !== "ALL");
    return (
      <div className="surface-enter py-14 px-4 text-center rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300">
        {category === "MOVIES" ? (
          <Film className="w-9 h-9 text-zinc-500 dark:text-zinc-400 mx-auto mb-2" aria-hidden="true" />
        ) : category === "GAMES" ? (
          <Gamepad2 className="w-9 h-9 text-zinc-500 dark:text-zinc-400 mx-auto mb-2" aria-hidden="true" />
        ) : (
          <div className="flex items-center justify-center gap-2 mx-auto mb-2">
            <Gamepad2 className="w-7 h-7 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
            <Film className="w-7 h-7 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
          </div>
        )}
        <h3 className="text-sm font-bold font-display text-zinc-900 dark:text-zinc-100">
          Sin resultados
        </h3>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
          {search
            ? `Nada coincide con "${search}".`
            : selectedGenre
            ? `No hay títulos de "${selectedGenre}".`
            : dateRange !== "ALL"
            ? `No hay títulos en el rango ${dateRange}.`
            : status !== "ALL"
            ? "No hay títulos con ese estado."
            : "Aún no hay elementos registrados."}
        </p>

        {hasFilters && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {onResetFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer"
              >
                Limpiar filtros
              </button>
            ) : (
              <>
                {search && onClearSearch && (
                  <button
                    type="button"
                    onClick={onClearSearch}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    Limpiar búsqueda
                  </button>
                )}
                {selectedGenre && onClearGenre && (
                  <button
                    type="button"
                    onClick={onClearGenre}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    Quitar género
                  </button>
                )}
                {dateRange !== "ALL" && onClearDateRange && (
                  <button
                    type="button"
                    onClick={onClearDateRange}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 cursor-pointer"
                  >
                    Quitar año
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div key={`${category}-${status}`} className={cn("surface-enter", className)}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {visibleItems.map((item) => {
          if (item.type === "GAME") {
            return (
              <GameCard
                key={`game-${item.data.id}`}
                game={item.data}
                onClick={() => onSelectGame(item.data)}
              />
            );
          }
          return (
            <MovieCard
              key={`movie-${item.data.id}`}
              movie={item.data}
              aspectRatio={category === "ALL" ? "video" : "poster"}
              onClick={() => onSelectMovie(item.data)}
            />
          );
        })}
      </div>

      {hasMore && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + ITEMS_PER_PAGE)}
            className="min-h-[42px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-white/10 hover:border-rose-500/40 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-[background-color,border-color,transform] duration-150 ease-(--ease-out) cursor-pointer active:scale-[0.97] shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
          >
            <span className="tabular-figures">
              Ver más ({combinedItems.length - visibleCount} restantes)
            </span>
            <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default BentoCatalogGrid;
