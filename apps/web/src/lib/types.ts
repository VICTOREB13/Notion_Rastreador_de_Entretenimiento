export interface AIEnrichmentData {
  vibeTags: string[];
  personalizedPitch: string;
  thematicTropes: string[];
  completionEstimateWeeks?: number;
  provider?: string;
  modelUsed?: string;
  rawResponse?: string;
}

export interface BaseCatalogItem {
  id: string;
  notionPageId: string;
  title: string;
  cleanTitle: string;
  genres: string[];
  status: string;
  lastPlayedAt?: string | null;
  completedAt?: string | null;
  completionDate?: string | null;
  startDate?: string | null;
  rating?: number | null;
  summary?: string | null;
  personalSummary?: string | null;
  userNotes?: string | null;
  coverLocalPath?: string | null;
  coverExpiryAt?: string | null;
  lastSyncAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  aiEnrichment?: AIEnrichmentData | null;
}

export interface GameItem extends BaseCatalogItem {
  steamAppId: number | null;
  playtimeForever: number;
  playtimeNotion: number;
  hltbMain: number | null;
  hltbCompletionist: number | null;
  coverUrl: string | null;
  link: string | null;
  platform: string;
  notionGenres?: string[];
}

export interface MovieItem extends BaseCatalogItem {
  tmdbId: number | null;
  posterUrl: string | null;
  overview: string | null;
  wikiUrl: string | null;
  year: number | null;
}

export interface LiveStatusGame {
  id: string;
  title: string;
  steamAppId: number;
  coverUrl: string | null;
  sessionStartedAt: string;
  sessionMinutes: number;
}

export interface LiveDebounceStatus {
  inGracePeriod: boolean;
  gracePeriodRemainingSeconds: number;
}

export interface LiveSteamStatus {
  isPlaying: boolean;
  game: LiveStatusGame | null;
  debounceStatus?: LiveDebounceStatus;
}

export interface DailyPlaytimePoint {
  date: string;
  hours: number;
}

export interface AnalyticsSummary {
  totalGames: number;
  totalPlaytimeHours: number;
  completedGames: number;
  completionRate: number;
  totalMovies: number;
  watchedMovies: number;
  estimatedWatchTimeHours?: number;
  movieCompletionRate?: number;
  currentStreakDays: number;
}

export interface AnalyticsData {
  summary: AnalyticsSummary;
  recentSessions: Array<{
    id: string;
    gameTitle: string;
    coverUrl: string | null;
    startedAt: string;
    endedAt: string | null;
    durationMinutes: number;
    isLive: boolean;
  }>;
  timeSeries: DailyPlaytimePoint[];
  topGames: Array<{
    id: string;
    title: string;
    hours: number;
    coverUrl: string | null;
  }>;
  genreDistribution: Array<{
    genre: string;
    count: number;
  }>;
}

export interface SystemSettingsData {
  isNotionConnected: boolean;
  isSteamConnected: boolean;
  isRawgConnected: boolean;
  isTmdbConnected: boolean;
  isGeminiConnected: boolean;
  activeProvider: string;
  activeModel: string;
  daemonOnline: boolean;
  uptime: number;
}

export interface ApiPagination {
  total: number;
  limit: number;
  offset: number;
}

export interface ApiListResponse<T> {
  success: boolean;
  data: T[];
  pagination: ApiPagination;
}

export interface ApiItemResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

export interface EnrichItemResponse {
  success: boolean;
  data?: {
    gameId?: string;
    movieId?: string;
    title: string;
    enrichment: AIEnrichmentData;
    cached: boolean;
  };
  error?: string;
}

export interface SyncTriggerResponse {
  success: boolean;
  message?: string;
  data?: {
    games?: {
      scannedSteam?: number;
      updatedNotion?: number;
      createdNotion?: number;
      skippedLowPlaytime?: number;
      durationMs?: number;
    };
    movies?: {
      moviesProcessed?: number;
      moviesEnriched?: number;
      moviesSkipped?: number;
      durationMs?: number;
    };
    timestamp?: string;
  };
}

export interface NotionSyncResponse {
  success: boolean;
  message?: string;
  data?: {
    games?: {
      gamesProcessed?: number;
      gamesCreated?: number;
      gamesUpdated?: number;
      processed?: number;
      created?: number;
      updated?: number;
      durationMs?: number;
    };
    movies?: {
      moviesProcessed?: number;
      moviesCreated?: number;
      moviesUpdated?: number;
      processed?: number;
      created?: number;
      updated?: number;
      durationMs?: number;
    };
    timestamp?: string;
  };
}

export interface BatchEnrichResult {
  totalPending: number;
  processed: number;
  success: number;
  errors: number;
  details: Array<{
    id: string;
    title: string;
    type: "GAME" | "MOVIE";
    success: boolean;
    error?: string;
  }>;
}
