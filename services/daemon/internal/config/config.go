package config

import (
	"os"
	"strconv"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

// Config centraliza la configuración sanitizada del daemon.
type Config struct {
	Port                   int
	Host                   string
	NodeEnv                string
	DatabaseURL            string
	CoversDir              string
	NotionToken            string
	NotionDatabaseIDGames  string
	NotionDatabaseIDMovies string
	SteamKey               string
	SteamUserID            string
	SteamPollIntervalMs    int
	NotionPollIntervalMs   int
	SteamGracePeriodMs     int
	GeminiAPIKey           string
	GeminiDefaultModel     string
	RawgKey                string
	TmdbKey                string
}

func cleanEnv(val string) string {
	v := strings.TrimSpace(val)
	if len(v) >= 2 && ((v[0] == '"' && v[len(v)-1] == '"') || (v[0] == '\'' && v[len(v)-1] == '\'')) {
		return strings.TrimSpace(v[1 : len(v)-1])
	}
	return v
}

func firstNonEmpty(keys ...string) string {
	for _, k := range keys {
		if v := cleanEnv(os.Getenv(k)); v != "" {
			return v
		}
	}
	return ""
}

func parsePositiveInt(raw string, fallback int) int {
	v := cleanEnv(raw)
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil || n <= 0 {
		return fallback
	}
	return n
}

// Load construye la configuración a partir de variables de entorno con aliases heredados.
func Load() Config {
	host := cleanEnv(os.Getenv("HOST"))
	if host == "" {
		host = "0.0.0.0"
	}
	env := cleanEnv(os.Getenv("NODE_ENV"))
	if env == "" {
		env = cleanEnv(os.Getenv("APP_ENV"))
	}
	if env == "" {
		env = "development"
	}
	dbURL := cleanEnv(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		dbURL = "file:./data/entertainment.db"
	}
	coversDir := cleanEnv(os.Getenv("COVERS_DIR"))
	if coversDir == "" {
		coversDir = "./data/covers"
	}
	model := domain.NormalizeAIModel(firstNonEmpty("GEMINI_MODEL", "GOOGLE_MODEL"))
	if model == "" {
		model = "gemini-2.5-flash"
	}

	return Config{
		Port:        parsePositiveInt(os.Getenv("PORT"), 3001),
		Host:        host,
		NodeEnv:     env,
		DatabaseURL: dbURL,
		CoversDir:   coversDir,
		NotionToken: domain.CleanNotionToken(firstNonEmpty(
			"NOTION_TOKEN",
			"NOTION_API_KEY",
			"NOTION_SECRET",
			"NOTION_KEY",
			"NOTION_INTEGRATION_TOKEN",
		)),
		NotionDatabaseIDGames: domain.CleanNotionID(firstNonEmpty(
			"DB_ID_GAMES",
			"NOTION_DB_GAMES",
			"NOTION_DATABASE_ID_GAMES",
			"NOTION_GAMES_DATABASE_ID",
			"NOTION_GAMES_DB_ID",
			"NOTION_DB_ID_GAMES",
			"GAMES_DB_ID",
			"GAMES_DATABASE_ID",
			"NOTION_DATABASE_ID",
		)),
		NotionDatabaseIDMovies: domain.CleanNotionID(firstNonEmpty(
			"DB_ID_MOVIES",
			"NOTION_DB_MOVIES",
			"NOTION_DATABASE_ID_MOVIES",
			"NOTION_MOVIES_DATABASE_ID",
			"NOTION_MOVIES_DB_ID",
			"NOTION_DB_ID_MOVIES",
			"MOVIES_DB_ID",
			"MOVIES_DATABASE_ID",
		)),
		SteamKey: firstNonEmpty(
			"STEAM_KEY",
			"STEAM_API_KEY",
			"STEAM_WEB_API_KEY",
		),
		SteamUserID: firstNonEmpty(
			"STEAM_USER_ID",
			"STEAM_ID",
			"STEAM_COMMUNITY_ID",
		),
		SteamPollIntervalMs:  parsePositiveInt(os.Getenv("STEAM_POLL_INTERVAL_MS"), 60000),
		NotionPollIntervalMs: parsePositiveInt(os.Getenv("NOTION_POLL_INTERVAL_MS"), 120000),
		SteamGracePeriodMs:   parsePositiveInt(os.Getenv("STEAM_GRACE_PERIOD_MS"), 180000),
		GeminiAPIKey:         firstNonEmpty("GEMINI_API_KEY", "GOOGLE_API_KEY"),
		GeminiDefaultModel:   model,
		RawgKey:              firstNonEmpty("RAWG_KEY", "RAWG_API_KEY"),
		TmdbKey:              firstNonEmpty("TMDB_KEY", "TMDB_API_KEY"),
	}
}
