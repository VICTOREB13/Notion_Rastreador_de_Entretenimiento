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

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const serverMsg =
      typeof payload?.error === "string"
        ? payload.error
        : typeof payload?.error?.message === "string"
        ? payload.error.message
        : errorMessage;
    throw new Error(serverMsg);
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
  return fetchJson<ApiListResponse<GameItem>>("/api/games", {
    query: {
      status: params.status,
      search: params.search,
      limit: params.all ? undefined : params.limit ?? 200,
      offset: params.all ? undefined : params.offset ?? 0,
      all: params.all ? "true" : undefined,
    },
    errorMessage: "No se pudo cargar el catálogo de videojuegos.",
  });
}

export async function fetchMovies(params: CatalogQueryParams = {}): Promise<ApiListResponse<MovieItem>> {
  return fetchJson<ApiListResponse<MovieItem>>("/api/movies", {
    query: {
      status: params.status,
      search: params.search,
      year: params.year,
      limit: params.all ? undefined : params.limit ?? 200,
      offset: params.all ? undefined : params.offset ?? 0,
      all: params.all ? "true" : undefined,
    },
    errorMessage: "No se pudo cargar el catálogo de películas.",
  });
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
  const json = await fetchJson<EnrichItemResponse>(
    `/api/games/${encodeURIComponent(id)}/enrich`,
    {
      method: "POST",
      body: JSON.stringify(options),
      errorMessage: "No se pudo generar el resumen IA del juego.",
    }
  );
  if (!json.success) {
    throw new Error(json.error || "No se pudo generar el resumen IA del juego.");
  }
  return json;
}

export async function enrichMovie(
  id: string,
  options: { force?: boolean; model?: string } = {}
): Promise<EnrichItemResponse> {
  const json = await fetchJson<EnrichItemResponse>(
    `/api/movies/${encodeURIComponent(id)}/enrich`,
    {
      method: "POST",
      body: JSON.stringify(options),
      errorMessage: "No se pudo generar el resumen IA de la película.",
    }
  );
  if (!json.success) {
    throw new Error(json.error || "No se pudo generar el resumen IA de la película.");
  }
  return json;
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
  if (!json.success) {
    throw new Error(json.error || "No se pudo procesar el lote de análisis IA.");
  }
  return json.data;
}

export function getBackupDownloadUrl(): string {
  return `${resolveApiBaseUrl()}/api/backup/export`;
}
