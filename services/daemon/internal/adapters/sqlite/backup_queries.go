package sqlite

import (
	"context"
	"database/sql"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

func maskSecret(p *string) *string {
	if p == nil || *p == "" {
		return nil
	}
	masked := "***"
	return &masked
}

func queryAllGames(ctx context.Context, db *sql.DB) ([]domain.Game, error) {
	rows, err := db.QueryContext(ctx, `SELECT `+gameColumns+` FROM "games"`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.Game, 0)
	for rows.Next() {
		g, err := scanGame(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

func queryAllMovies(ctx context.Context, db *sql.DB) ([]domain.Movie, error) {
	rows, err := db.QueryContext(ctx, `SELECT `+movieColumns+` FROM "movies"`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.Movie, 0)
	for rows.Next() {
		m, err := scanMovie(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func queryAllSessions(ctx context.Context, db *sql.DB) ([]domain.GameSession, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT "id","gameId","steamAppId","startedAt","endedAt","durationMinutes","isLive","createdAt","updatedAt" FROM "game_sessions"`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.GameSession, 0)
	for rows.Next() {
		var s domain.GameSession
		var steamID sql.NullInt64
		var started, ended, created, updated any
		var isLive int
		if err := rows.Scan(&s.ID, &s.GameID, &steamID, &started, &ended, &s.DurationMinutes, &isLive, &created, &updated); err != nil {
			return nil, err
		}
		s.SteamAppID = nullIntPtr(steamID)
		s.StartedAt = scanTime(started)
		s.EndedAt = scanTimePtr(ended)
		s.IsLive = isLive != 0
		s.CreatedAt = scanTime(created)
		s.UpdatedAt = scanTime(updated)
		out = append(out, s)
	}
	return out, rows.Err()
}

func queryAllDaily(ctx context.Context, db *sql.DB) ([]domain.DailyPlaytime, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT "id","date","gameId","minutes","createdAt","updatedAt" FROM "daily_playtime"`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.DailyPlaytime, 0)
	for rows.Next() {
		var d domain.DailyPlaytime
		var created, updated any
		if err := rows.Scan(&d.ID, &d.Date, &d.GameID, &d.Minutes, &created, &updated); err != nil {
			return nil, err
		}
		d.CreatedAt = scanTime(created)
		d.UpdatedAt = scanTime(updated)
		out = append(out, d)
	}
	return out, rows.Err()
}

func queryAllEnrichments(ctx context.Context, db *sql.DB) ([]domain.AiEnrichment, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT "id","targetType","targetId","vibeTags","personalizedPitch","thematicTropes","completionEstimateWeeks","provider","modelUsed","rawResponse","createdAt","updatedAt" FROM "ai_enrichments"`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.AiEnrichment, 0)
	for rows.Next() {
		e, err := scanEnrichment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func queryAllMaskedSettings(ctx context.Context, db *sql.DB) ([]domain.AiSettings, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT "id","activeProvider","geminiApiKey","deepseekApiKey","groqApiKey","ollamaBaseUrl","selectedModel","temperature","createdAt","updatedAt" FROM "ai_settings"`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.AiSettings, 0)
	for rows.Next() {
		var s domain.AiSettings
		var gKey, dKey, qKey, ollama sql.NullString
		var created, updated any
		if err := rows.Scan(&s.ID, &s.ActiveProvider, &gKey, &dKey, &qKey, &ollama, &s.SelectedModel, &s.Temperature, &created, &updated); err != nil {
			return nil, err
		}
		s.GeminiAPIKey = maskSecret(nullStrPtr(gKey))
		s.DeepseekAPIKey = maskSecret(nullStrPtr(dKey))
		s.GroqAPIKey = maskSecret(nullStrPtr(qKey))
		s.OllamaBaseURL = nullStrPtr(ollama)
		s.CreatedAt = scanTime(created)
		s.UpdatedAt = scanTime(updated)
		out = append(out, s)
	}
	return out, rows.Err()
}
