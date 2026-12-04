"use client";

import React, { useMemo } from "react";
import { Search, X, ArrowUpDown, Filter, Calendar, RotateCcw } from "lucide-react";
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
    const allOption: SelectOption<string> = {
      value: "ALL",
      label: "Todos los géneros",
      badge: totalCount > 0 ? String(totalCount) : undefined,
    };
    const genreSelectOptions: SelectOption<string>[] = normalizedGenres.map((g) => ({
      value: g.name,
      label: g.name,
      badge: g.count !== undefined ? String(g.count) : undefined,
    }));
    return [allOption, ...genreSelectOptions];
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
            { id: "GAMES", label: `🎮 Videojuegos (${totalGames})` },
            { id: "MOVIES", label: `🎬 Películas & Series (${totalMovies})` },
          ]}
          value={category}
          onChange={(val) => onCategoryChange(val as CategoryFilter)}
          size="md"
          ariaLabel="Filtro de categorías de entretenimiento"
          className="self-start max-w-full overflow-x-auto shadow-xs shrink-0"
        />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="w-full sm:w-52 lg:w-56 shrink-0">
            <CustomSelect<SortOption>
              value={sortBy}
              onChange={onSortByChange}
              options={[
                { value: "recent", label: "Jugados recientemente" },
                { value: "playtime", label: "Más jugados" },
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
                "w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200 pointer-events-none",
                search ? "text-rose-500" : "text-zinc-400 dark:text-zinc-500 group-focus-within/search:text-rose-500"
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
              placeholder="Buscar títulos, géneros o notas..."
              aria-label="Buscar títulos, géneros o notas... (Ctrl+K o /)"
              className="w-full pl-10 pr-16 py-2 rounded-full bg-zinc-100 dark:bg-zinc-900/80 border border-zinc-200 dark:border-white/10 text-xs text-zinc-900 dark:text-zinc-200 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-hidden focus:border-rose-500/60 focus:ring-2 focus:ring-rose-500/20 transition-all duration-200 shadow-inner [&::-webkit-search-cancel-button]:appearance-none"
            />
            {search ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Limpiar búsqueda"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-white transition-all duration-200 cursor-pointer hover:scale-110 active:scale-95 hover:rotate-90"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-zinc-800/80 text-[10px] font-mono text-zinc-400 dark:text-zinc-500 shadow-2xs">
                  <span>Ctrl+K</span>
                </kbd>
                <kbd className="inline-flex sm:hidden items-center px-1.5 py-0.5 rounded border border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-zinc-800/80 text-[10px] font-mono text-zinc-400 dark:text-zinc-500 shadow-2xs">
                  /
                </kbd>
              </div>
            )}
          </search>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-zinc-200/60 dark:border-white/5">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5">
          <span className="text-zinc-400 dark:text-zinc-500 text-[11px] font-mono uppercase tracking-wider hidden sm:inline shrink-0">
            Estado:
          </span>
          <SpringSegmentedControl
            options={[
              { id: "ALL", label: "Todos" },
              { id: "PLAYING", label: "En Curso" },
              { id: "TODO", label: "Pendientes" },
              { id: "COMPLETED", label: "Completados" },
            ]}
            value={status}
            onChange={(val) => onStatusChange(val as StatusFilter)}
            size="sm"
            ariaLabel="Filtro por estado de progreso"
            className="shrink-0 shadow-xs"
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
                ariaLabel="Filtrar por rango de fechas o año"
                active={Boolean(dateRange && dateRange !== "ALL")}
              />
            </div>
          )}

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label="Limpiar todos los filtros aplicados"
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 hover:border-rose-500/50 transition-all duration-150 cursor-pointer active:scale-95 shadow-2xs shrink-0 animate-in fade-in duration-200"
              title="Restablecer filtros activos"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-600 dark:text-rose-300">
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
