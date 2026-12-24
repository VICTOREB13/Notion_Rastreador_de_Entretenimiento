"use client";

import React, { useMemo } from "react";
import { Search, X, ArrowUpDown, Filter, Calendar, RotateCcw, Gamepad2, Film } from "lucide-react";
import { SpringSegmentedControl } from "@/components/ui/SpringSegmentedControl";
import { CustomSelect, type SelectOption } from "@/components/ui/CustomSelect";
import { cn } from "@/lib/utils";
import {
  DATE_RANGE_OPTIONS,
  getItemYears,
  isYearInDateRange,
  matchesDateRange,
  type CategoryFilter,
  type StatusFilter,
  type SortOption,
  type DateRangeFilter,
  type GenreEntry,
} from "./catalogFilters";

export {
  DATE_RANGE_OPTIONS,
  getItemYears,
  isYearInDateRange,
  matchesDateRange,
};
export type {
  CategoryFilter,
  StatusFilter,
  SortOption,
  DateRangeFilter,
  GenreEntry,
};

export interface CatalogHeaderProps {
  category: CategoryFilter;
  onCategoryChange: (cat: CategoryFilter) => void;
  status: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
  sortBy: SortOption;
  onSortByChange: (sort: SortOption) => void;
  selectedGenre: string | null;
  onGenreChange: (genre: string | null) => void;
  availableGenres?: GenreEntry[];
  dateRange?: DateRangeFilter;
  onDateRangeChange?: (range: DateRangeFilter) => void;
  onResetFilters?: () => void;
  search: string;
  onSearchChange: (search: string) => void;
  searchInputRef?: React.Ref<HTMLInputElement>;
  totalGames?: number;
  totalMovies?: number;
  className?: string;
}

export function CatalogHeader({
  category,
  onCategoryChange,
  status,
  onStatusChange,
  sortBy,
  onSortByChange,
  selectedGenre,
  onGenreChange,
  availableGenres = [],
  dateRange = "ALL",
  onDateRangeChange,
  onResetFilters,
  search,
  onSearchChange,
  searchInputRef,
  totalGames = 0,
  totalMovies = 0,
  className,
}: CatalogHeaderProps) {
  const normalizedGenres = useMemo(
    () => availableGenres.map((g) => (typeof g === "string" ? { name: g, count: undefined } : g)),
    [availableGenres]
  );

  const genreOptions = useMemo<SelectOption<string>[]>(() => {
    const totalCount =
      category === "GAMES" ? totalGames : category === "MOVIES" ? totalMovies : totalGames + totalMovies;
    return [
      {
        value: "ALL",
        label: "Todos los géneros",
        badge: totalCount > 0 ? String(totalCount) : undefined,
      },
      ...normalizedGenres.map((g) => ({
        value: g.name,
        label: g.name,
        badge: g.count !== undefined ? String(g.count) : undefined,
      })),
    ];
  }, [category, totalGames, totalMovies, normalizedGenres]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (status !== "ALL") count++;
    if (selectedGenre !== null && selectedGenre !== "ALL") count++;
    if (dateRange && dateRange !== "ALL") count++;
    if (search.trim().length > 0) count++;
    return count;
  }, [status, selectedGenre, dateRange, search]);

  const handleResetFilters = () => {
    if (onResetFilters) {
      onResetFilters();
    } else {
      onStatusChange("ALL");
      onGenreChange(null);
      if (onDateRangeChange) onDateRangeChange("ALL");
      onSearchChange("");
    }
  };

  return (
    <div className={cn("relative z-20 space-y-3.5", className)}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <SpringSegmentedControl
          options={[
            { id: "ALL", label: `Colección (${totalGames + totalMovies})` },
            {
              id: "GAMES",
              label: `Juegos (${totalGames})`,
              icon: <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />,
            },
            {
              id: "MOVIES",
              label: `Películas (${totalMovies})`,
              icon: <Film className="w-3.5 h-3.5" aria-hidden="true" />,
            },
          ]}
          value={category}
          onChange={(val) => onCategoryChange(val as CategoryFilter)}
          size="md"
          ariaLabel="Filtrar por tipo de título"
          className="self-start max-w-full overflow-x-auto scrollbar-none shrink-0"
        />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="w-full sm:w-52 lg:w-56 shrink-0">
            <CustomSelect<SortOption>
              value={sortBy}
              onChange={onSortByChange}
              options={[
                { value: "recent", label: "Actividad reciente" },
                { value: "completion", label: "Fecha de culminación" },
                { value: "playtime", label: "Más horas jugadas" },
                { value: "rating", label: "Mejor calificados" },
                { value: "alphabetical", label: "Alfabético (A-Z)" },
              ]}
              size="sm"
              icon={ArrowUpDown}
              ariaLabel="Ordenar catálogo"
            />
          </div>

          <search role="search" className="group/search relative w-full sm:w-72 lg:w-80">
            <Search
              aria-hidden="true"
              className={cn(
                "w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150 pointer-events-none",
                search ? "text-rose-600 dark:text-rose-400" : "text-zinc-500 dark:text-zinc-400 group-focus-within/search:text-rose-600 dark:group-focus-within/search:text-rose-400"
              )}
            />
            <input
              ref={searchInputRef}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar títulos, géneros o reseñas..."
              aria-label="Buscar títulos, géneros o reseñas... (Ctrl+K o /)"
              className="w-full h-10 sm:h-9 pl-10 pr-16 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-500 dark:placeholder-zinc-400 focus:outline-hidden focus:border-rose-500/70 focus:ring-2 focus:ring-rose-500/20 transition-[border-color,box-shadow] duration-150 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {search ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] sm:min-w-[28px] sm:min-h-[28px] rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-[background-color,color,transform] duration-150 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-400 leading-none">
                  Ctrl+K
                </kbd>
                <kbd className="inline-flex sm:hidden items-center px-1.5 py-0.5 rounded border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-400 leading-none">
                  /
                </kbd>
              </div>
            )}
          </search>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-zinc-200/70 dark:border-white/10">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5">
          <span className="eyebrow-caps text-zinc-600 dark:text-zinc-400 text-xs font-medium hidden sm:inline shrink-0">
            Estado
          </span>
          <SpringSegmentedControl
            options={[
              { id: "ALL", label: "Todos" },
              { id: "PLAYING", label: "En curso" },
              { id: "TODO", label: "Pendientes" },
              { id: "COMPLETED", label: "Completados" },
            ]}
            value={status}
            onChange={(val) => onStatusChange(val as StatusFilter)}
            size="sm"
            ariaLabel="Filtrar por estado"
            className="shrink-0"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="w-full sm:w-48 lg:w-52 shrink-0">
            <CustomSelect<string>
              value={selectedGenre || "ALL"}
              onChange={(val) => onGenreChange(val === "ALL" ? null : val)}
              options={genreOptions}
              size="sm"
              icon={Filter}
              placeholder="Todos los géneros"
              ariaLabel="Filtrar por género"
              searchable
              searchPlaceholder="Buscar género..."
              active={Boolean(selectedGenre && selectedGenre !== "ALL")}
              menuClassName="min-w-[15rem] sm:min-w-[16rem]"
              disabled={genreOptions.length <= 1 && totalGames + totalMovies === 0}
            />
          </div>

          {onDateRangeChange && (
            <div className="w-full sm:w-44 lg:w-48 shrink-0">
              <CustomSelect<DateRangeFilter>
                value={dateRange}
                onChange={(val) => onDateRangeChange(val as DateRangeFilter)}
                options={DATE_RANGE_OPTIONS}
                size="sm"
                icon={Calendar}
                placeholder="Cualquier año"
                ariaLabel="Filtrar por año"
                active={Boolean(dateRange && dateRange !== "ALL")}
              />
            </div>
          )}

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label="Limpiar filtros aplicados"
              className="surface-enter h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/30 transition-[background-color,border-color,transform] duration-150 cursor-pointer active:scale-[0.97] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Limpiar</span>
              <span className="tabular-figures px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 leading-none">
                {activeFiltersCount}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default CatalogHeader;
