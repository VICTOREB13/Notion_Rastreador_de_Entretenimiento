package ports

import (
	"context"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

// GameFilter define filtros de consulta paginada para videojuegos.
type GameFilter struct {
	Status string
	Search string
	Limit  int
	Offset int
	All    bool
}

// GameUpsert contiene los campos mutables para crear o coalescer un videojuego.
type GameUpsert struct {
	NotionPageID         string
	Title                string
	CleanTitle           string
	SteamAppID           *int
	PlaytimeForever      float64
	HasPlaytime          bool
	PlaytimeNotion       float64
	HasPlaytimeNotion    bool
	HltbMain             *float64
	HltbCompletionist    *float64
	CoverURL             *string
	CoverExpiryAt        *string
	CoverLocalPath       *string
	PendingPush          *bool
	Genres               *string
	NotionGenres         *string
	Rating               *float64
	HasRating            bool
	CompletedAt          *string
	CompletionDate       *string
	UserNotes            *string
	PersonalSummary      *string
	Summary              *string
	Link                 *string
	Platform             string
	Status               string
	StartDate            *string
	LastSyncAt           *time.Time
	AuthoritativeReplace bool
}

// MovieFilter define filtros de consulta paginada para películas.
type MovieFilter struct {
	Status string
	Search string
	Year   *int
	Limit  int
	Offset int
	All    bool
}

// MovieUpsert contiene los campos mutables para crear o coalescer una película.
type MovieUpsert struct {
	NotionPageID         string
	Title                string
	CleanTitle           string
	TmdbID               *int
	PosterURL            *string
	CoverExpiryAt        *string
	CoverLocalPath       *string
	PendingPush          *bool
	Overview             *string
	Genres               *string
	WikiURL              *string
	Status               string
	Year                 *int
	CompletionDate       *string
	Rating               *float64
	HasRating            bool
	Summary              *string
	LastSyncAt           *time.Time
	AuthoritativeReplace bool
}

// AiSettingsUpdate representa cambios parciales sobre la fila default de ai_settings.
type AiSettingsUpdate struct {
	ActiveProvider *string
	SelectedModel  *string
	Temperature    *float64
	GeminiAPIKey   *string
	DeepseekAPIKey *string
	GroqAPIKey     *string
	OllamaBaseURL  *string
}

// AiEnrichmentUpsert representa la escritura idempotente en ai_enrichments.
type AiEnrichmentUpsert struct {
	TargetType              string
	TargetID                string
	VibeTags                string
	PersonalizedPitch       string
	ThematicTropes          string
	CompletionEstimateWeeks *float64
	Provider                string
	ModelUsed               string
	RawResponse             *string
}

// BackupSnapshot contiene el volcado serializable de todas las tablas locales.
type BackupSnapshot struct {
	Version    string            `json:"version"`
	ExportedAt string            `json:"exportedAt"`
	Counts     map[string]int    `json:"counts"`
	Data       BackupSnapshotSet `json:"data"`
}

// BackupSnapshotSet contiene los registros por tabla con claves de IA enmascaradas.
type BackupSnapshotSet struct {
	Games         []domain.Game          `json:"games"`
	Movies        []domain.Movie         `json:"movies"`
	GameSessions  []domain.GameSession   `json:"gameSessions"`
	DailyPlaytime []domain.DailyPlaytime `json:"dailyPlaytime"`
	AiEnrichments []domain.AiEnrichment  `json:"aiEnrichments"`
	AiSettings    []domain.AiSettings    `json:"aiSettings"`
}

type GameRepo interface {
	FindByID(ctx context.Context, id string) (*domain.Game, error)
	FindByNotionPageID(ctx context.Context, notionPageID string) (*domain.Game, error)
	FindBySteamAppID(ctx context.Context, steamAppID int) (*domain.Game, error)
	FindByCleanTitle(ctx context.Context, cleanTitle string) (*domain.Game, error)
	Upsert(ctx context.Context, in GameUpsert) (*domain.Game, error)
	List(ctx context.Context, filter GameFilter) ([]domain.Game, int, error)
	UpdatePlaytime(ctx context.Context, id string, playtimeForever float64, playtimeNotion *float64) (*domain.Game, error)
	UpdateStatus(ctx context.Context, id string, status string) (*domain.Game, error)
	UpdateCoverCache(ctx context.Context, id string, coverURL, localPath, expiryAt *string) error
	SetPendingPush(ctx context.Context, id string, pending bool) error
	Delete(ctx context.Context, id string) error
}

type MovieRepo interface {
	FindByID(ctx context.Context, id string) (*domain.Movie, error)
	FindByNotionPageID(ctx context.Context, notionPageID string) (*domain.Movie, error)
	FindByTmdbID(ctx context.Context, tmdbID int) (*domain.Movie, error)
	FindByCleanTitle(ctx context.Context, cleanTitle string) (*domain.Movie, error)
	Upsert(ctx context.Context, in MovieUpsert) (*domain.Movie, error)
	List(ctx context.Context, filter MovieFilter) ([]domain.Movie, int, error)
	UpdateStatus(ctx context.Context, id string, status string) (*domain.Movie, error)
	UpdateCoverCache(ctx context.Context, id string, posterURL, localPath, expiryAt *string) error
	Delete(ctx context.Context, id string) error
}

type SessionRepo interface {
	FindActiveSession(ctx context.Context) (*domain.GameSession, error)
	StartSession(ctx context.Context, gameID string, steamAppID *int, startedAt time.Time) (*domain.GameSession, error)
	CloseSession(ctx context.Context, sessionID string, endedAt time.Time, durationMinutes int) (*domain.GameSession, error)
	GetRecentSessions(ctx context.Context, limit int) ([]domain.GameSession, error)
	TouchSession(ctx context.Context, sessionID string) error
	Delete(ctx context.Context, id string) error
}

type DailyPlaytimeRepo interface {
	RecordPlaytime(ctx context.Context, date string, gameID string, additionalMinutes int) (*domain.DailyPlaytime, error)
	GetTimeSeries(ctx context.Context, days int) ([]domain.TimeSeriesPoint, error)
}

type AiSettingsRepo interface {
	GetSettings(ctx context.Context) (*domain.AiSettings, error)
	UpdateSettings(ctx context.Context, in AiSettingsUpdate) (*domain.AiSettings, error)
}

type AiEnrichmentRepo interface {
	FindByTarget(ctx context.Context, targetType, targetID string) (*domain.AiEnrichment, error)
	FindManyByTargets(ctx context.Context, targetType string, targetIDs []string) (map[string]domain.AiEnrichmentResult, error)
	GetParsedEnrichment(ctx context.Context, targetType, targetID string) (*domain.AiEnrichmentResult, error)
	ListTargetIDs(ctx context.Context, targetType string) (map[string]bool, error)
	Upsert(ctx context.Context, in AiEnrichmentUpsert) (*domain.AiEnrichment, error)
}

type AnalyticsRepo interface {
	GetAnalytics(ctx context.Context, days int) (*domain.AnalyticsPayload, error)
}

type BackupRepo interface {
	ExportBackup(ctx context.Context) (*BackupSnapshot, error)
}
