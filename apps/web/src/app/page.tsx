"use client";

import React, { useMemo, useRef, useState } from "react";
import { BrandHeader } from "@/components/brand/BrandHeader";
import { DarkIslandSplineCard } from "@/components/brand/DarkIslandSplineCard";
import { SegmentedProgressCard } from "@/components/brand/SegmentedProgressCard";
import { LiveGamingBadge } from "@/components/live/LiveGamingBadge";
import {
  CatalogHeader,
  type CategoryFilter,
  type StatusFilter,
  type SortOption,
  type DateRangeFilter,
} from "@/components/catalog/CatalogHeader";
import { BentoCatalogGrid } from "@/components/catalog/BentoCatalogGrid";
import { AiRecommendationHero } from "@/components/catalog/AiRecommendationHero";
import { ItemDetailModal } from "@/components/detail/ItemDetailModal";
import { TelemetryModal } from "@/components/settings/TelemetryModal";
import { AnalyticsModal } from "@/components/analytics/AnalyticsModal";
import { QuickSyncButton } from "@/components/showcase/QuickSyncButton";
import { ShowcaseAlerts } from "@/components/showcase/ShowcaseAlerts";
import { ShowcaseMetricsBand } from "@/components/showcase/ShowcaseMetricsBand";
import {
  collectAvailableGenres,
  mapStatusToApiParams,
  selectFeaturedItem,
} from "@/components/showcase/showcaseHelpers";
import { useKeyboardShortcuts } from "@/lib/useKeyboardShortcuts";
import { useTheme } from "@/lib/theme";
import { APP_VERSION } from "@/lib/version";
import {
  useLiveStatusQuery,
  useAnalyticsQuery,
  useGamesQuery,
  useMoviesQuery,
  useServerEvents,
  useTriggerSyncMutation,
  useSyncNotionMutation,
} from "@/lib/hooks";
import type { GameItem, MovieItem } from "@/lib/types";

export default function EntertainmentShowcasePage() {
  const [timeRange, setTimeRange] = useState<"7D" | "30D" | "90D">("30D");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRangeFilter>("ALL");
  const [search, setSearch] = useState("");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<{
    item: GameItem | MovieItem;
    type: "GAME" | "MOVIE";
  } | null>(null);
  const [isTelemetryOpen, setIsTelemetryOpen] = useState(false);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { toggleTheme } = useTheme();

  useKeyboardShortcuts({
    onSearchFocus: () => {
      const input = searchInputRef.current;
      if (!input) return;
      input.focus({ preventScroll: true });
      input.select();
      const catalogEl = document.getElementById("catalogo");
      if (catalogEl) {
        const reduced =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        catalogEl.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      }
    },
    onEscape: () => {
      if (selectedItem) setSelectedItem(null);
      if (isTelemetryOpen) setIsTelemetryOpen(false);
      if (isAnalyticsOpen) setIsAnalyticsOpen(false);
    },
    onToggleTheme: toggleTheme,
  });

  const { isConnected: isSSEActive } = useServerEvents();
  const pushSyncMutation = useTriggerSyncMutation();
  const pullSyncMutation = useSyncNotionMutation();
  const isQuickSyncing = pushSyncMutation.isPending || pullSyncMutation.isPending;

  const daysNumber = timeRange === "7D" ? 7 : timeRange === "30D" ? 30 : 90;
  const { gameStatus, movieStatus } = mapStatusToApiParams(status);

  const { data: liveStatus, isLoading: isLiveLoading } = useLiveStatusQuery();
  const {
    data: analytics,
    isLoading: isAnalyticsLoading,
    isError: isAnalyticsError,
    refetch: refetchAnalytics,
  } = useAnalyticsQuery(daysNumber);
  const {
    data: gamesData,
    isLoading: isGamesLoading,
    isError: isGamesError,
    refetch: refetchGames,
  } = useGamesQuery({ status: gameStatus, all: true });
  const {
    data: moviesData,
    isLoading: isMoviesLoading,
    isError: isMoviesError,
    refetch: refetchMovies,
  } = useMoviesQuery({ status: movieStatus, all: true });

  const games = gamesData?.data ?? [];
  const movies = moviesData?.data ?? [];
  const summary = analytics?.summary;

  const timeSeries = useMemo(
    () => (analytics?.timeSeries || []).map((pt) => ({ label: pt.date.slice(5), value: pt.hours })),
    [analytics?.timeSeries]
  );
  const availableGenres = useMemo(
    () => collectAvailableGenres(category, games, movies),
    [category, games, movies]
  );
  const featuredItem = useMemo(
    () => selectFeaturedItem(category, games, movies),
    [category, games, movies]
  );

  const handleQuickNotionSync = async () => {
    await pullSyncMutation.mutateAsync();
    await pushSyncMutation.mutateAsync();
  };

  const resetFilters = () => {
    setStatus("ALL");
    setSelectedGenre(null);
    setDateRange("ALL");
    setSearch("");
  };

  const retryFailedQueries = () => {
    if (isGamesError) refetchGames();
    if (isMoviesError) refetchMovies();
    if (isAnalyticsError) refetchAnalytics();
  };

  return (
    <>
      <a href="#catalogo" className="skip-link">
        Ir al catálogo
      </a>
      <main className="min-h-screen bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 pb-16 pt-6 sm:pt-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <BrandHeader
          version={APP_VERSION}
          onOpenTelemetry={() => setIsTelemetryOpen(true)}
          onOpenAnalytics={() => setIsAnalyticsOpen(true)}
          statusContent={
            <>
              <LiveGamingBadge status={liveStatus} isLoading={isLiveLoading} />
              {isSSEActive && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 whitespace-nowrap"
                  title="Actualización automática activa"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Live Sync
                </span>
              )}
            </>
          }
          actions={
            <QuickSyncButton
              isSyncing={isQuickSyncing}
              onSync={handleQuickNotionSync}
              onErrorChange={setSyncError}
            />
          }
        />

        <ShowcaseAlerts
          syncError={syncError}
          onDismissSyncError={() => setSyncError(null)}
          hasLoadError={isGamesError || isMoviesError || isAnalyticsError}
          onRetry={retryFailedQueries}
        />

        <ShowcaseMetricsBand
          summary={summary}
          gamesCount={games.length}
          moviesCount={movies.length}
        />

        <section id="ritmo" className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          <h2 className="sr-only">Ritmo y progreso</h2>
          <div className="lg:col-span-2 h-full">
            <DarkIslandSplineCard
              title="Ritmo de juego"
              totalHours={timeSeries.reduce((acc, p) => acc + p.value, 0)}
              streakDays={summary?.currentStreakDays ?? 0}
              dataPoints={timeSeries}
              isLoading={isAnalyticsLoading}
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
            />
          </div>
          <div className="h-full">
            <SegmentedProgressCard
              title="Finalización"
              subtitle="Juegos completados"
              currentPercentage={summary?.completionRate ?? 0}
              targetPercentage={50}
              count={summary?.completedGames ?? 0}
              total={summary?.totalGames ?? games.length}
            />
          </div>
        </section>

        {featuredItem && (
          <section className="mt-8">
            <AiRecommendationHero
              item={featuredItem.item}
              itemType={featuredItem.type}
              onSelectItem={(it, tp) => setSelectedItem({ item: it, type: tp })}
            />
          </section>
        )}

        <section id="catalogo" className="mt-12 space-y-6">
          <h2 className="sr-only">Catálogo</h2>
          <CatalogHeader
            category={category}
            onCategoryChange={(cat) => {
              setCategory(cat);
              setSelectedGenre(null);
              setDateRange("ALL");
            }}
            status={status}
            onStatusChange={setStatus}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            selectedGenre={selectedGenre}
            onGenreChange={setSelectedGenre}
            availableGenres={availableGenres}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            onResetFilters={resetFilters}
            search={search}
            onSearchChange={setSearch}
            searchInputRef={searchInputRef}
            totalGames={summary?.totalGames ?? games.length}
            totalMovies={summary?.totalMovies ?? movies.length}
          />
          <BentoCatalogGrid
            category={category}
            status={status}
            search={search}
            sortBy={sortBy}
            selectedGenre={selectedGenre}
            dateRange={dateRange}
            games={games}
            movies={movies}
            isLoading={
              category === "GAMES"
                ? isGamesLoading
                : category === "MOVIES"
                ? isMoviesLoading
                : isGamesLoading || isMoviesLoading
            }
            onClearSearch={() => setSearch("")}
            onClearGenre={() => setSelectedGenre(null)}
            onClearDateRange={() => setDateRange("ALL")}
            onResetFilters={resetFilters}
            onSelectGame={(g) => setSelectedItem({ item: g, type: "GAME" })}
            onSelectMovie={(m) => setSelectedItem({ item: m, type: "MOVIE" })}
          />
        </section>

        <ItemDetailModal
          item={selectedItem?.item ?? null}
          type={selectedItem?.type ?? null}
          onClose={() => setSelectedItem(null)}
        />
        <TelemetryModal isOpen={isTelemetryOpen} onClose={() => setIsTelemetryOpen(false)} />
        <AnalyticsModal isOpen={isAnalyticsOpen} onClose={() => setIsAnalyticsOpen(false)} />
      </main>
    </>
  );
}
