package ports

import (
	"context"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

// NotionPageDelta representa una página recuperada de la API REST de Notion.
type NotionPageDelta struct {
	ID             string         `json:"id"`
	LastEditedTime string         `json:"lastEditedTime"`
	Properties     map[string]any `json:"properties"`
	Archived       bool           `json:"archived"`
	Cover          map[string]any `json:"cover,omitempty"`
	Icon           map[string]any `json:"icon,omitempty"`
}

// NotionBlock representa un bloque textual extraído de GET /v1/blocks/{id}/children.
type NotionBlock struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	Text string `json:"text"`
}

// NotionClient encapsula las operaciones REST sobre Notion API.
type NotionClient interface {
	FetchModifiedPages(ctx context.Context, databaseID string, lastEditedAfter time.Time) ([]NotionPageDelta, error)
	FetchAllPages(ctx context.Context, databaseID string) ([]NotionPageDelta, error)
	FetchPageBlocks(ctx context.Context, pageID string) ([]NotionBlock, error)
	GetPage(ctx context.Context, pageID string) (*NotionPageDelta, error)
	CreatePage(ctx context.Context, databaseID string, properties map[string]any, cover, icon map[string]any) (*NotionPageDelta, error)
	UpdatePage(ctx context.Context, pageID string, properties map[string]any, cover, icon map[string]any) (*NotionPageDelta, error)
}

// SteamOwnedGame representa un juego retornado por Steam Web API.
type SteamOwnedGame struct {
	AppID           int    `json:"appId"`
	Name            string `json:"name"`
	PlaytimeMinutes int    `json:"playtimeMinutes"`
	ImgIconURL      string `json:"imgIconUrl,omitempty"`
}

// SteamPlayerSummary representa la actividad en vivo de un usuario Steam.
type SteamPlayerSummary struct {
	SteamID       string
	PersonaName   string
	IsPlaying     bool
	GameID        *int
	GameExtraInfo string
	IsError       bool
}

// SteamStoreDetails contiene metadatos de tienda Steam en español.
type SteamStoreDetails struct {
	AppID            int
	Name             string
	HeaderImage      string
	Genres           []string
	ShortDescription string
}

// SteamClient consulta biblioteca, estado en vivo y detalles de Steam.
type SteamClient interface {
	GetOwnedGames(ctx context.Context, steamID string) ([]SteamOwnedGame, error)
	GetRecentlyPlayedGames(ctx context.Context, steamID string) ([]SteamOwnedGame, error)
	GetCombinedGames(ctx context.Context, steamID string) ([]SteamOwnedGame, error)
	GetPlayerSummary(ctx context.Context, steamID string) (SteamPlayerSummary, error)
	GetAppDetails(ctx context.Context, appID int) (*SteamStoreDetails, error)
}

type RawgGameMatch struct {
	BackgroundImage string
	Genres          []string
}

type RawgClient interface {
	SearchGame(ctx context.Context, title string) (*RawgGameMatch, error)
}

type TmdbMovieMatch struct {
	ID            int
	Title         string
	OriginalTitle string
	Overview      string
	PosterPath    string
	ReleaseDate   string
	Genres        []string
}

type TmdbClient interface {
	SearchMovie(ctx context.Context, title string, year *int) (*TmdbMovieMatch, error)
	GetMovieDetails(ctx context.Context, tmdbID int, language string) (*TmdbMovieMatch, error)
}

type HltbEstimate struct {
	MainHours          *float64
	CompletionistHours *float64
}

type HltbClient interface {
	SearchDuration(ctx context.Context, title string) (HltbEstimate, error)
}

type WikipediaClient interface {
	SearchArticleURL(ctx context.Context, query, language string) (string, error)
	SearchGameWikiURL(ctx context.Context, gameTitle string) (string, error)
	SearchMovieWikiURL(ctx context.Context, movieTitle string) (string, error)
}

// AiPromptPayload encapsula los datos de contexto enviados al modelo de IA.
type AiPromptPayload struct {
	Title              string
	Type               string // "GAME" | "MOVIE"
	Overview           string
	Genres             []string
	PlaytimeOrDuration string
	UserContext        string
}

// AIProvider abstrae la inferencia estructurada de enriquecimiento IA.
type AIProvider interface {
	ID() string
	DefaultModel() string
	GenerateEnrichment(ctx context.Context, payload AiPromptPayload, modelOverride, apiKeyOverride string, temperature float64) (*domain.AiEnrichmentResult, error)
	TestConnection(ctx context.Context, apiKeyOverride, modelOverride string) bool
}

// CachedCover representa un archivo de portada almacenado localmente.
type CachedCover struct {
	LocalPath   string
	ContentType string
	Data        []byte
	ExpiryAt    *string
}

// CoverCache gestiona la descarga y persistencia de imágenes de portada en disco.
type CoverCache interface {
	Load(entity, id string) (*CachedCover, error)
	FetchAndStore(ctx context.Context, entity, id, remoteURL string) (*CachedCover, error)
}
