package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type AnalyticsRepo struct {
	db       *sql.DB
	sessions *SessionRepo
	daily    *DailyPlaytimeRepo
}

func NewAnalyticsRepo(db *sql.DB, sessions *SessionRepo, daily *DailyPlaytimeRepo) *AnalyticsRepo {
	return &AnalyticsRepo{db: db, sessions: sessions, daily: daily}
}

func (r *AnalyticsRepo) GetAnalytics(ctx context.Context, days int) (*domain.AnalyticsPayload, error) {
	if days < 1 {
		days = 30
	}
	var totalGames, completedGames, totalMovies, watchedMovies int
	var sumPlaytime sql.NullFloat64

	if err := r.db.QueryRowContext(ctx, `SELECT COUNT(*), COALESCE(SUM(CASE WHEN "status"='Jugado' THEN 1 ELSE 0 END),0), COALESCE(SUM("playtimeForever"),0) FROM "games"`).
		Scan(&totalGames, &completedGames, &sumPlaytime); err != nil {
		return nil, err
	}
	if err := r.db.QueryRowContext(ctx, `SELECT COUNT(*), COALESCE(SUM(CASE WHEN "status"='Vista' THEN 1 ELSE 0 END),0) FROM "movies"`).
		Scan(&totalMovies, &watchedMovies); err != nil {
		return nil, err
	}
	totalPlaytimeHours := math.Round(sumPlaytime.Float64*10) / 10
	completionRate := 0.0
	if totalGames > 0 {
		completionRate = math.Round((float64(completedGames)/float64(totalGames))*10000) / 100
	}
	estimatedWatch := math.Round(float64(watchedMovies)*2.0*10) / 10
	movieRate := 0.0
	if totalMovies > 0 {
		movieRate = math.Round((float64(watchedMovies)/float64(totalMovies))*10000) / 100
	}

	topGames, err := r.queryTopGames(ctx, 5)
	if err != nil {
		return nil, err
	}
	timeSeries, err := r.daily.GetTimeSeries(ctx, days)
	if err != nil {
		return nil, err
	}
	sessionsRaw, err := r.sessions.GetRecentSessions(ctx, 10)
	if err != nil {
		return nil, err
	}
	recentSessions := make([]domain.RecentSession, 0, len(sessionsRaw))
	for _, s := range sessionsRaw {
		var ended *string
		if s.EndedAt != nil {
			v := s.EndedAt.UTC().Format(time.RFC3339Nano)
			ended = &v
		}
		title := ""
		var cover *string
		if s.Game != nil {
			title = s.Game.Title
			cover = s.Game.CoverURL
		}
		recentSessions = append(recentSessions, domain.RecentSession{
			ID:              s.ID,
			GameTitle:       title,
			CoverURL:        cover,
			StartedAt:       s.StartedAt.UTC().Format(time.RFC3339Nano),
			EndedAt:         ended,
			DurationMinutes: s.DurationMinutes,
			IsLive:          s.IsLive,
		})
	}
	genres, err := r.queryGenreDistribution(ctx, 10)
	if err != nil {
		return nil, err
	}
	return &domain.AnalyticsPayload{
		Summary: domain.AnalyticsSummary{
			TotalGames:              totalGames,
			TotalPlaytimeHours:      totalPlaytimeHours,
			CompletedGames:          completedGames,
			CompletionRate:          completionRate,
			TotalMovies:             totalMovies,
			WatchedMovies:           watchedMovies,
			EstimatedWatchTimeHours: estimatedWatch,
			MovieCompletionRate:     movieRate,
			CurrentStreakDays:       CalculateStreak(timeSeries, time.Now()),
		},
		RecentSessions:    recentSessions,
		TimeSeries:        timeSeries,
		TopGames:          topGames,
		GenreDistribution: genres,
	}, nil
}

func (r *AnalyticsRepo) queryTopGames(ctx context.Context, limit int) ([]domain.TopGame, error) {
	rows, err := r.db.QueryContext(ctx,
		`SELECT "id","title","playtimeForever","coverUrl" FROM "games" ORDER BY "playtimeForever" DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.TopGame, 0)
	for rows.Next() {
		var tg domain.TopGame
		var cover sql.NullString
		if err := rows.Scan(&tg.ID, &tg.Title, &tg.Hours, &cover); err != nil {
			return nil, err
		}
		tg.CoverURL = nullStrPtr(cover)
		out = append(out, tg)
	}
	return out, rows.Err()
}

func (r *AnalyticsRepo) queryGenreDistribution(ctx context.Context, limit int) ([]domain.GenreCount, error) {
	counts := make(map[string]int)
	collect := func(query string) error {
		rows, err := r.db.QueryContext(ctx, query)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var raw sql.NullString
			if err := rows.Scan(&raw); err != nil {
				return err
			}
			for _, g := range parseGenresFlexible(raw.String) {
				if clean := strings.TrimSpace(g); clean != "" {
					counts[clean]++
				}
			}
		}
		return rows.Err()
	}
	if err := collect(`SELECT "genres" FROM "games"`); err != nil {
		return nil, err
	}
	if err := collect(`SELECT "genres" FROM "movies"`); err != nil {
		return nil, err
	}
	list := make([]domain.GenreCount, 0, len(counts))
	for genre, count := range counts {
		list = append(list, domain.GenreCount{Genre: genre, Count: count})
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].Count != list[j].Count {
			return list[i].Count > list[j].Count
		}
		return list[i].Genre < list[j].Genre
	})
	if len(list) > limit {
		list = list[:limit]
	}
	return list, nil
}

func parseGenresFlexible(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	var arr []string
	if err := json.Unmarshal([]byte(raw), &arr); err == nil {
		return arr
	}
	return strings.Split(raw, ",")
}

// CalculateStreak calcula días consecutivos con horas > 0 hasta hoy o ayer local.
func CalculateStreak(series []domain.TimeSeriesPoint, now time.Time) int {
	active := make(map[string]bool)
	for _, p := range series {
		if p.Hours > 0 {
			active[p.Date] = true
		}
	}
	if len(active) == 0 {
		return 0
	}
	check := now
	dateStr := domain.FormatLocalDate(check)
	if !active[dateStr] {
		check = check.AddDate(0, 0, -1)
		dateStr = domain.FormatLocalDate(check)
		if !active[dateStr] {
			return 0
		}
	}
	streak := 0
	for active[dateStr] {
		streak++
		check = check.AddDate(0, 0, -1)
		dateStr = domain.FormatLocalDate(check)
	}
	return streak
}

// BackupRepo exporta todas las tablas enmascarando claves sensibles de IA.
type BackupRepo struct{ db *sql.DB }

func NewBackupRepo(db *sql.DB) *BackupRepo { return &BackupRepo{db: db} }

func (r *BackupRepo) ExportBackup(ctx context.Context) (*ports.BackupSnapshot, error) {
	games, err := queryAllGames(ctx, r.db)
	if err != nil {
		return nil, err
	}
	movies, err := queryAllMovies(ctx, r.db)
	if err != nil {
		return nil, err
	}
	sessions, err := queryAllSessions(ctx, r.db)
	if err != nil {
		return nil, err
	}
	daily, err := queryAllDaily(ctx, r.db)
	if err != nil {
		return nil, err
	}
	enrichments, err := queryAllEnrichments(ctx, r.db)
	if err != nil {
		return nil, err
	}
	settings, err := queryAllMaskedSettings(ctx, r.db)
	if err != nil {
		return nil, err
	}
	return &ports.BackupSnapshot{
		Version:    "1.0",
		ExportedAt: time.Now().UTC().Format(time.RFC3339Nano),
		Counts: map[string]int{
			"games":         len(games),
			"movies":        len(movies),
			"gameSessions":  len(sessions),
			"dailyPlaytime": len(daily),
			"aiEnrichments": len(enrichments),
			"aiSettings":    len(settings),
		},
		Data: ports.BackupSnapshotSet{
			Games:         games,
			Movies:        movies,
			GameSessions:  sessions,
			DailyPlaytime: daily,
			AiEnrichments: enrichments,
			AiSettings:    settings,
		},
	}, nil
}
