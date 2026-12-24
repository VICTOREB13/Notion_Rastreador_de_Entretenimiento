package domain

import "time"

// Game representa una fila de la tabla SQLite games.
type Game struct {
	ID                string     `json:"id"`
	NotionPageID      string     `json:"notionPageId"`
	Title             string     `json:"title"`
	CleanTitle        string     `json:"cleanTitle"`
	SteamAppID        *int       `json:"steamAppId"`
	PlaytimeForever   float64    `json:"playtimeForever"`
	PlaytimeNotion    float64    `json:"playtimeNotion"`
	HltbMain          *float64   `json:"hltbMain"`
	HltbCompletionist *float64   `json:"hltbCompletionist"`
	CoverURL          *string    `json:"coverUrl"`
	CoverExpiryAt     *string    `json:"coverExpiryAt,omitempty"`
	CoverLocalPath    *string    `json:"coverLocalPath,omitempty"`
	PendingPush       bool       `json:"pendingPush,omitempty"`
	Genres            string     `json:"genres"`
	NotionGenres      string     `json:"notionGenres"`
	Rating            *float64   `json:"rating"`
	CompletedAt       *string    `json:"completedAt"`
	CompletionDate    *string    `json:"completionDate"`
	UserNotes         *string    `json:"userNotes"`
	PersonalSummary   *string    `json:"personalSummary"`
	Summary           *string    `json:"summary"`
	Link              *string    `json:"link"`
	Platform          string     `json:"platform"`
	Status            string     `json:"status"`
	StartDate         *string    `json:"startDate"`
	LastSyncAt        *time.Time `json:"lastSyncAt"`
	CreatedAt         time.Time  `json:"createdAt"`
	UpdatedAt         time.Time  `json:"updatedAt"`
}

// GameDTO expone la vista HTTP compatible con apps/web.
type GameDTO struct {
	ID                string              `json:"id"`
	NotionPageID      string              `json:"notionPageId"`
	Title             string              `json:"title"`
	CleanTitle        string              `json:"cleanTitle"`
	SteamAppID        *int                `json:"steamAppId"`
	PlaytimeForever   float64             `json:"playtimeForever"`
	PlaytimeNotion    float64             `json:"playtimeNotion"`
	HltbMain          *float64            `json:"hltbMain"`
	HltbCompletionist *float64            `json:"hltbCompletionist"`
	CoverURL          *string             `json:"coverUrl"`
	CoverExpiryAt     *string             `json:"coverExpiryAt,omitempty"`
	CoverLocalPath    *string             `json:"coverLocalPath,omitempty"`
	Genres            []string            `json:"genres"`
	NotionGenres      []string            `json:"notionGenres"`
	Rating            *float64            `json:"rating"`
	CompletedAt       *string             `json:"completedAt"`
	CompletionDate    *string             `json:"completionDate"`
	UserNotes         *string             `json:"userNotes"`
	PersonalSummary   *string             `json:"personalSummary"`
	Summary           *string             `json:"summary"`
	Link              *string             `json:"link"`
	Platform          string              `json:"platform"`
	Status            string              `json:"status"`
	StartDate         *string             `json:"startDate"`
	LastSyncAt        *time.Time          `json:"lastSyncAt"`
	CreatedAt         time.Time           `json:"createdAt"`
	UpdatedAt         time.Time           `json:"updatedAt"`
	AiEnrichment      *AiEnrichmentResult `json:"aiEnrichment"`
}

// Movie representa una fila de la tabla SQLite movies.
type Movie struct {
	ID             string     `json:"id"`
	NotionPageID   string     `json:"notionPageId"`
	Title          string     `json:"title"`
	CleanTitle     string     `json:"cleanTitle"`
	TmdbID         *int       `json:"tmdbId"`
	PosterURL      *string    `json:"posterUrl"`
	CoverExpiryAt  *string    `json:"coverExpiryAt,omitempty"`
	CoverLocalPath *string    `json:"coverLocalPath,omitempty"`
	PendingPush    bool       `json:"pendingPush,omitempty"`
	Overview       *string    `json:"overview"`
	Genres         string     `json:"genres"`
	WikiURL        *string    `json:"wikiUrl"`
	Status         string     `json:"status"`
	Year           *int       `json:"year"`
	CompletionDate *string    `json:"completionDate"`
	Rating         *float64   `json:"rating"`
	Summary        *string    `json:"summary"`
	LastSyncAt     *time.Time `json:"lastSyncAt"`
	CreatedAt      time.Time  `json:"createdAt"`
	UpdatedAt      time.Time  `json:"updatedAt"`
}

// MovieDTO expone la vista HTTP compatible con apps/web.
type MovieDTO struct {
	ID             string              `json:"id"`
	NotionPageID   string              `json:"notionPageId"`
	Title          string              `json:"title"`
	CleanTitle     string              `json:"cleanTitle"`
	TmdbID         *int                `json:"tmdbId"`
	PosterURL      *string             `json:"posterUrl"`
	CoverExpiryAt  *string             `json:"coverExpiryAt,omitempty"`
	CoverLocalPath *string             `json:"coverLocalPath,omitempty"`
	Overview       *string             `json:"overview"`
	Genres         []string            `json:"genres"`
	WikiURL        *string             `json:"wikiUrl"`
	Status         string              `json:"status"`
	Year           *int                `json:"year"`
	CompletionDate *string             `json:"completionDate"`
	Rating         *float64            `json:"rating"`
	Summary        *string             `json:"summary"`
	LastSyncAt     *time.Time          `json:"lastSyncAt"`
	CreatedAt      time.Time           `json:"createdAt"`
	UpdatedAt      time.Time           `json:"updatedAt"`
	AiEnrichment   *AiEnrichmentResult `json:"aiEnrichment"`
}

// GameSession representa una sesión en vivo o histórica de juego.
type GameSession struct {
	ID              string     `json:"id"`
	GameID          string     `json:"gameId"`
	SteamAppID      *int       `json:"steamAppId"`
	StartedAt       time.Time  `json:"startedAt"`
	EndedAt         *time.Time `json:"endedAt"`
	DurationMinutes int        `json:"durationMinutes"`
	IsLive          bool       `json:"isLive"`
	CreatedAt       time.Time  `json:"createdAt"`
	UpdatedAt       time.Time  `json:"updatedAt"`
	Game            *Game      `json:"game,omitempty"`
}

// DailyPlaytime acumula minutos jugados por fecha local y juego.
type DailyPlaytime struct {
	ID        string    `json:"id"`
	Date      string    `json:"date"`
	GameID    string    `json:"gameId"`
	Minutes   int       `json:"minutes"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// TimeSeriesPoint representa horas jugadas agregadas en una fecha YYYY-MM-DD.
type TimeSeriesPoint struct {
	Date  string  `json:"date"`
	Hours float64 `json:"hours"`
}

// AiEnrichment representa una fila cruda de ai_enrichments.
type AiEnrichment struct {
	ID                      string    `json:"id"`
	TargetType              string    `json:"targetType"`
	TargetID                string    `json:"targetId"`
	VibeTags                string    `json:"vibeTags"`
	PersonalizedPitch       string    `json:"personalizedPitch"`
	ThematicTropes          string    `json:"thematicTropes"`
	CompletionEstimateWeeks *float64  `json:"completionEstimateWeeks"`
	Provider                string    `json:"provider"`
	ModelUsed               string    `json:"modelUsed"`
	RawResponse             *string   `json:"rawResponse"`
	CreatedAt               time.Time `json:"createdAt"`
	UpdatedAt               time.Time `json:"updatedAt"`
}

// AiEnrichmentResult es el contrato parseado expuesto en HTTP.
type AiEnrichmentResult struct {
	VibeTags                []string `json:"vibeTags"`
	PersonalizedPitch       string   `json:"personalizedPitch"`
	ThematicTropes          []string `json:"thematicTropes"`
	CompletionEstimateWeeks *float64 `json:"completionEstimateWeeks,omitempty"`
	Provider                string   `json:"provider,omitempty"`
	ModelUsed               string   `json:"modelUsed,omitempty"`
	RawResponse             *string  `json:"rawResponse,omitempty"`
}

// AiSettings almacena configuración y claves de proveedores de IA.
type AiSettings struct {
	ID             string    `json:"id"`
	ActiveProvider string    `json:"activeProvider"`
	GeminiAPIKey   *string   `json:"geminiApiKey"`
	DeepseekAPIKey *string   `json:"deepseekApiKey"`
	GroqAPIKey     *string   `json:"groqApiKey"`
	OllamaBaseURL  *string   `json:"ollamaBaseUrl"`
	SelectedModel  string    `json:"selectedModel"`
	Temperature    float64   `json:"temperature"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

// AnalyticsPayload agrupa las métricas devueltas por GET /api/analytics.
type AnalyticsPayload struct {
	Summary           AnalyticsSummary `json:"summary"`
	RecentSessions    []RecentSession  `json:"recentSessions"`
	TimeSeries        []TimeSeriesPoint `json:"timeSeries"`
	TopGames          []TopGame        `json:"topGames"`
	GenreDistribution []GenreCount     `json:"genreDistribution"`
}

type AnalyticsSummary struct {
	TotalGames              int     `json:"totalGames"`
	TotalPlaytimeHours      float64 `json:"totalPlaytimeHours"`
	CompletedGames          int     `json:"completedGames"`
	CompletionRate          float64 `json:"completionRate"`
	TotalMovies             int     `json:"totalMovies"`
	WatchedMovies           int     `json:"watchedMovies"`
	EstimatedWatchTimeHours float64 `json:"estimatedWatchTimeHours"`
	MovieCompletionRate     float64 `json:"movieCompletionRate"`
	CurrentStreakDays       int     `json:"currentStreakDays"`
}

type RecentSession struct {
	ID              string  `json:"id"`
	GameTitle       string  `json:"gameTitle"`
	CoverURL        *string `json:"coverUrl"`
	StartedAt       string  `json:"startedAt"`
	EndedAt         *string `json:"endedAt"`
	DurationMinutes int     `json:"durationMinutes"`
	IsLive          bool    `json:"isLive"`
}

type TopGame struct {
	ID       string  `json:"id"`
	Title    string  `json:"title"`
	Hours    float64 `json:"hours"`
	CoverURL *string `json:"coverUrl"`
}

type GenreCount struct {
	Genre string `json:"genre"`
	Count int    `json:"count"`
}
