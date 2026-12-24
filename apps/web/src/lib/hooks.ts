"use client";

import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchLiveStatus,
  fetchAnalytics,
  fetchGames,
  fetchMovies,
  fetchGameDetail,
  fetchMovieDetail,
  enrichGame,
  enrichMovie,
  fetchSystemSettings,
  triggerManualSync,
  triggerNotionSync,
  triggerBatchEnrich,
  type CatalogQueryParams,
} from "./api";
import type { EnrichItemResponse } from "./types";

export const CATALOG_INVALIDATION_KEYS = [
  ["games"],
  ["movies"],
  ["game"],
  ["movie"],
  ["analytics"],
  ["liveStatus"],
  ["systemSettings"],
] as const;

export function invalidateCatalogQueries(queryClient: ReturnType<typeof useQueryClient>) {
  for (const queryKey of CATALOG_INVALIDATION_KEYS) {
    queryClient.invalidateQueries({ queryKey: [...queryKey] });
  }
}

export function useLiveStatusQuery() {
  return useQuery({
    queryKey: ["liveStatus"],
    queryFn: fetchLiveStatus,
    refetchInterval: 60000,
    staleTime: 30000,
  });
}

export function useAnalyticsQuery(days = 30) {
  return useQuery({
    queryKey: ["analytics", days],
    queryFn: () => fetchAnalytics(days),
    refetchInterval: 300000,
    staleTime: 120000,
  });
}

export function useGamesQuery(params: CatalogQueryParams = {}) {
  return useQuery({
    queryKey: ["games", params],
    queryFn: () => fetchGames(params),
    refetchInterval: 300000,
    staleTime: 120000,
  });
}

export function useMoviesQuery(params: CatalogQueryParams = {}) {
  return useQuery({
    queryKey: ["movies", params],
    queryFn: () => fetchMovies(params),
    refetchInterval: 300000,
    staleTime: 120000,
  });
}

export function useGameDetailQuery(id: string | null) {
  return useQuery({
    queryKey: ["game", id],
    queryFn: () => (id ? fetchGameDetail(id) : null),
    enabled: Boolean(id),
  });
}

export function useMovieDetailQuery(id: string | null) {
  return useQuery({
    queryKey: ["movie", id],
    queryFn: () => (id ? fetchMovieDetail(id) : null),
    enabled: Boolean(id),
  });
}

function createEnrichMutation(
  entity: "game" | "movie",
  fn: (id: string, opt?: { force?: boolean; model?: string }) => Promise<EnrichItemResponse>
) {
  return () => {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: ({ id, options }: { id: string; options?: { force?: boolean; model?: string } }) =>
        fn(id, options),
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries({ queryKey: [entity === "game" ? "games" : "movies"] });
        queryClient.invalidateQueries({ queryKey: [entity, variables.id] });
        queryClient.invalidateQueries({ queryKey: ["analytics"] });
      },
    });
  };
}

export const useEnrichGameMutation = createEnrichMutation("game", enrichGame);
export const useEnrichMovieMutation = createEnrichMutation("movie", enrichMovie);

export function useSystemSettingsQuery() {
  return useQuery({
    queryKey: ["systemSettings"],
    queryFn: fetchSystemSettings,
    refetchInterval: 120000,
    staleTime: 60000,
  });
}

export function useTriggerSyncMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: triggerManualSync,
    onSuccess: () => invalidateCatalogQueries(queryClient),
  });
}

export function useSyncNotionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: triggerNotionSync,
    onSuccess: () => invalidateCatalogQueries(queryClient),
  });
}

export function useBatchEnrichMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (options?: {
      limit?: number;
      delayMs?: number;
      targetType?: "ALL" | "GAME" | "MOVIE";
      force?: boolean;
      model?: string;
    }) => triggerBatchEnrich(options),
    onSuccess: () => invalidateCatalogQueries(queryClient),
  });
}

export function useServerEvents() {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("EventSource" in window)) {
      return;
    }

    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let attempts = 0;

    const scheduleReconnect = () => {
      if (disposed) return;
      const delayMs = Math.min(30000, 3000 * Math.pow(1.5, attempts));
      attempts = Math.min(attempts + 1, 6);
      reconnectTimer = setTimeout(connect, delayMs);
    };

    const connect = () => {
      if (disposed) return;
      try {
        eventSource = new EventSource("/api/events");

        eventSource.addEventListener("connected", () => {
          attempts = 0;
          setIsConnected(true);
          setLastEvent("connected");
        });

        eventSource.addEventListener("ping", () => {
          setIsConnected(true);
        });

        eventSource.addEventListener("catalog_updated", () => {
          setLastEvent("catalog_updated");
          invalidateCatalogQueries(queryClient);
          queryClient.invalidateQueries({ queryKey: ["game"] });
          queryClient.invalidateQueries({ queryKey: ["movie"] });
        });

        eventSource.addEventListener("live_status_updated", () => {
          setLastEvent("live_status_updated");
          queryClient.invalidateQueries({ queryKey: ["liveStatus"] });
        });

        eventSource.onerror = () => {
          setIsConnected(false);
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          scheduleReconnect();
        };
      } catch {
        setIsConnected(false);
        scheduleReconnect();
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (eventSource) eventSource.close();
    };
  }, [queryClient]);

  return { isConnected, lastEvent };
}
