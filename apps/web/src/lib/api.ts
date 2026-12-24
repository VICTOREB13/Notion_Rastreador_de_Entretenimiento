import type {
  AnalyticsData,
  ApiItemResponse,
  ApiListResponse,
  BatchEnrichResult,
  EnrichItemResponse,
  GameItem,
  LiveSteamStatus,
  MovieItem,
  NotionSyncResponse,
  SyncTriggerResponse,
  SystemSettingsData,
} from "./types";

export function resolveApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
  }
  return (process.env.INTERNAL_API_URL || "http://127.0.0.1:3001").replace(/\/+$/, "");
}

function buildUrl(path: string, query?: Record<string, string | number | boolean | undefined>): string {
  const base = resolveApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const params = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        params.set(key, String(value));
      }
    }
  }
  const qs = params.toString();
  return `${base}${normalizedPath}${qs ? `?${qs}` : ""}`;
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const err = (payload as { error?: unknown }).error;
    if (typeof err === "string" && err.trim()) return err;
    if (err && typeof err === "object") {
      const msg = (err as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim()) return msg;
    }
  }
  return fallback;
}

async function fetchJson<T>(
  path: string,
  options: RequestInit & { query?: Record<string, string | number | boolean | undefined>; errorMessage?: string } = {}
): Promise<T> {
  const { query, errorMessage = "Error de conexión con la API", headers, ...init } = options;
  const url = buildUrl(path, query);
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new Error(extractErrorMessage(payload, errorMessage));
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(errorMessage);
  }

  if ((payload as { success?: unknown }).success === false) {
    throw new Error(extractErrorMessage(payload, errorMessage));
  }

  return payload as T;
}

export interface CatalogQueryParams {
  status?: string;
  search?: string;
  year?: number;
  limit?: number;
  offset?: number;
  all?: boolean;
}

async function fetchAllPages<T>(
  path: string,
  params: CatalogQueryParams,
  errorMessage: string
): Promise<ApiListResponse<T>> {
  const first = await fetchJson<ApiListResponse<T>>(path, {
    query: {
      status: params.status,
      search: params.search,
      year: params.year,
      limit: params.all ? undefined : params.limit ?? 200,
      offset: params.all ? undefined : params.offset ?? 0,
      all: params.all ? "true" : undefined,
    },
    errorMessage,
  });

  if (!params.all) return first;
  const firstItems = Array.isArray(first.data) ? first.data : [];
  const total = first.pagination?.total ?? firstItems.length;
  if (firstItems.length >= total || firstItems.length === 0) return first;

  const collected = [...firstItems];
  const pageSize = Math.max(first.pagination?.limit || firstItems.length, 1);
  while (collected.length < total) {
    const next = await fetchJson<ApiListResponse<T>>(path, {
      query: {
        status: params.status,
        search: params.search,
        year: params.year,
        limit: pageSize,
        offset: collected.length,
      },
      errorMessage,
    });
    const chunk = Array.isArray(next.data) ? next.data : [];
    if (chunk.length === 0) break;
    collected.push(...chunk);
  }

  return {
    ...first,
    data: collected,
    pagination: { total: Math.max(total, collected.length), limit: collected.length, offset: 0 },
  };
}

export function getNotionMediaUrl(entity: "game" | "movie", id: string): string {
  return `${resolveApiBaseUrl()}/api/media/notion/${entity}/${encodeURIComponent(id)}`;
}

export async function fetchLiveStatus(): Promise<LiveSteamStatus> {
  const json = await fetchJson<ApiItemResponse<LiveSteamStatus>>("/api/live/status", {
    errorMessage: "No se pudo obtener el estado de Steam.",
  });
  return json.data;
}

export async function fetchAnalytics(days = 30): Promise<AnalyticsData> {
  const json = await fetchJson<ApiItemResponse<AnalyticsData>>("/api/analytics", {
    query: { days },
    errorMessage: "No se pudieron cargar las analíticas.",
  });
  return json.data;
}

export async function fetchGames(params: CatalogQueryParams = {}): Promise<ApiListResponse<GameItem>> {
  return fetchAllPages<GameItem>("/api/games", params, "No se pudo cargar el catálogo de videojuegos.");
}

export async function fetchMovies(params: CatalogQueryParams = {}): Promise<ApiListResponse<MovieItem>> {
  return fetchAllPages<MovieItem>("/api/movies", params, "No se pudo cargar el catálogo de películas.");
}

export async function fetchGameDetail(id: string): Promise<GameItem> {
  const json = await fetchJson<ApiItemResponse<GameItem>>(
    `/api/games/${encodeURIComponent(id)}`,
    { errorMessage: "No se pudo cargar la ficha del videojuego." }
  );
  return json.data;
}

export async function fetchMovieDetail(id: string): Promise<MovieItem> {
  const json = await fetchJson<ApiItemResponse<MovieItem>>(
    `/api/movies/${encodeURIComponent(id)}`,
    { errorMessage: "No se pudo cargar la ficha de la película." }
  );
  return json.data;
}

export async function enrichGame(
  id: string,
  options: { force?: boolean; model?: string } = {}
): Promise<EnrichItemResponse> {
  return fetchJson<EnrichItemResponse>(`/api/games/${encodeURIComponent(id)}/enrich`, {
    method: "POST",
    body: JSON.stringify(options),
    errorMessage: "No se pudo generar el resumen IA del juego.",
  });
}

export async function enrichMovie(
  id: string,
  options: { force?: boolean; model?: string } = {}
): Promise<EnrichItemResponse> {
  return fetchJson<EnrichItemResponse>(`/api/movies/${encodeURIComponent(id)}/enrich`, {
    method: "POST",
    body: JSON.stringify(options),
    errorMessage: "No se pudo generar el resumen IA de la película.",
  });
}

export async function fetchSystemSettings(): Promise<SystemSettingsData> {
  const json = await fetchJson<ApiItemResponse<SystemSettingsData>>("/api/settings", {
    errorMessage: "No se pudo obtener el estado del sistema.",
  });
  return json.data;
}

export async function triggerManualSync(): Promise<SyncTriggerResponse> {
  return fetchJson<SyncTriggerResponse>("/api/sync/trigger", {
    method: "POST",
    errorMessage: "No se pudo sincronizar Steam hacia Notion.",
  });
}

export async function triggerNotionSync(): Promise<NotionSyncResponse> {
  return fetchJson<NotionSyncResponse>("/api/sync/notion", {
    method: "POST",
    errorMessage: "No se pudo sincronizar desde Notion.",
  });
}

export async function triggerBatchEnrich(
  options: {
    limit?: number;
    delayMs?: number;
    targetType?: "ALL" | "GAME" | "MOVIE";
    force?: boolean;
    model?: string;
  } = {}
): Promise<BatchEnrichResult> {
  const json = await fetchJson<ApiItemResponse<BatchEnrichResult>>("/api/enrich/batch", {
    method: "POST",
    body: JSON.stringify(options),
    errorMessage: "No se pudo procesar el lote de análisis IA.",
  });
  return json.data;
}

export function getBackupDownloadUrl(): string {
  return `${resolveApiBaseUrl()}/api/backup/export`;
}
