package sqlite

import (
	"database/sql"
	"strconv"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

type scanner interface {
	Scan(dest ...any) error
}

func nullStrPtr(ns sql.NullString) *string {
	if !ns.Valid {
		return nil
	}
	v := ns.String
	return &v
}

func nullIntPtr(ni sql.NullInt64) *int {
	if !ni.Valid {
		return nil
	}
	v := int(ni.Int64)
	return &v
}

func nullFloatPtr(nf sql.NullFloat64) *float64 {
	if !nf.Valid {
		return nil
	}
	v := nf.Float64
	return &v
}

func toNullString(p *string) sql.NullString {
	if p == nil {
		return sql.NullString{}
	}
	return sql.NullString{String: *p, Valid: true}
}

func toNullInt(p *int) sql.NullInt64 {
	if p == nil {
		return sql.NullInt64{}
	}
	return sql.NullInt64{Int64: int64(*p), Valid: true}
}

func toNullFloat(p *float64) sql.NullFloat64 {
	if p == nil {
		return sql.NullFloat64{}
	}
	return sql.NullFloat64{Float64: *p, Valid: true}
}

func toNullMillis(p *time.Time) sql.NullInt64 {
	if p == nil || p.IsZero() {
		return sql.NullInt64{}
	}
	return sql.NullInt64{Int64: p.UTC().UnixMilli(), Valid: true}
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func parseSQLiteTime(raw any) (time.Time, bool) {
	if raw == nil {
		return time.Time{}, false
	}
	switch v := raw.(type) {
	case time.Time:
		return v.UTC(), true
	case int64:
		if v > 1e12 || v < -1e12 {
			return time.UnixMilli(v).UTC(), true
		}
		return time.Unix(v, 0).UTC(), true
	case float64:
		iv := int64(v)
		if iv > 1e12 || iv < -1e12 {
			return time.UnixMilli(iv).UTC(), true
		}
		return time.Unix(iv, 0).UTC(), true
	case []byte:
		return parseTimeString(string(v))
	case string:
		return parseTimeString(v)
	default:
		return time.Time{}, false
	}
}

func parseTimeString(s string) (time.Time, bool) {
	trimmed := strings.TrimSpace(s)
	if trimmed == "" {
		return time.Time{}, false
	}
	if n, err := strconv.ParseInt(trimmed, 10, 64); err == nil {
		return parseSQLiteTime(n)
	}
	layouts := []string{
		time.RFC3339Nano,
		time.RFC3339,
		"2006-01-02 15:04:05.999999999-07:00",
		"2006-01-02 15:04:05.999999999",
		"2006-01-02 15:04:05",
		"2006-01-02",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, trimmed); err == nil {
			return t.UTC(), true
		}
	}
	return time.Time{}, false
}

func scanTime(raw any) time.Time {
	t, _ := parseSQLiteTime(raw)
	return t
}

func scanTimePtr(raw any) *time.Time {
	t, ok := parseSQLiteTime(raw)
	if !ok {
		return nil
	}
	return &t
}

const gameColumns = `"id", "notionPageId", "title", "cleanTitle", "steamAppId", "playtimeForever", "playtimeNotion",
	"hltbMain", "hltbCompletionist", "coverUrl", "coverExpiryAt", "coverLocalPath", "pendingPush",
	"genres", "notionGenres", "rating", "completedAt", "completionDate",
	"userNotes", "personalSummary", "summary", "link", "platform", "status", "startDate",
	"lastSyncAt", "createdAt", "updatedAt"`

func scanGame(s scanner) (domain.Game, error) {
	var g domain.Game
	var steamAppID sql.NullInt64
	var hltbMain, hltbComp, rating sql.NullFloat64
	var coverURL, coverExpiry, coverLocal sql.NullString
	var completedAt, completionDate, userNotes, personalSummary, summary, link, startDate sql.NullString
	var pendingPush int
	var lastSync, createdAt, updatedAt any
	err := s.Scan(
		&g.ID, &g.NotionPageID, &g.Title, &g.CleanTitle, &steamAppID, &g.PlaytimeForever, &g.PlaytimeNotion,
		&hltbMain, &hltbComp, &coverURL, &coverExpiry, &coverLocal, &pendingPush,
		&g.Genres, &g.NotionGenres, &rating, &completedAt, &completionDate,
		&userNotes, &personalSummary, &summary, &link, &g.Platform, &g.Status, &startDate,
		&lastSync, &createdAt, &updatedAt,
	)
	if err != nil {
		return g, err
	}
	g.SteamAppID = nullIntPtr(steamAppID)
	g.HltbMain = nullFloatPtr(hltbMain)
	g.HltbCompletionist = nullFloatPtr(hltbComp)
	g.CoverURL = nullStrPtr(coverURL)
	g.CoverExpiryAt = nullStrPtr(coverExpiry)
	g.CoverLocalPath = nullStrPtr(coverLocal)
	g.PendingPush = pendingPush != 0
	g.Rating = nullFloatPtr(rating)
	g.CompletedAt = nullStrPtr(completedAt)
	g.CompletionDate = nullStrPtr(completionDate)
	g.UserNotes = nullStrPtr(userNotes)
	g.PersonalSummary = nullStrPtr(personalSummary)
	g.Summary = nullStrPtr(summary)
	g.Link = nullStrPtr(link)
	g.StartDate = nullStrPtr(startDate)
	g.LastSyncAt = scanTimePtr(lastSync)
	g.CreatedAt = scanTime(createdAt)
	g.UpdatedAt = scanTime(updatedAt)
	return g, nil
}

const movieColumns = `"id", "notionPageId", "title", "cleanTitle", "tmdbId", "posterUrl", "coverExpiryAt",
	"coverLocalPath", "pendingPush", "overview", "genres", "wikiUrl", "status", "year",
	"completionDate", "rating", "summary", "lastSyncAt", "createdAt", "updatedAt"`

func scanMovie(s scanner) (domain.Movie, error) {
	var m domain.Movie
	var tmdbID, year sql.NullInt64
	var rating sql.NullFloat64
	var posterURL, coverExpiry, coverLocal, overview, wikiURL, completionDate, summary sql.NullString
	var pendingPush int
	var lastSync, createdAt, updatedAt any
	err := s.Scan(
		&m.ID, &m.NotionPageID, &m.Title, &m.CleanTitle, &tmdbID, &posterURL, &coverExpiry,
		&coverLocal, &pendingPush, &overview, &m.Genres, &wikiURL, &m.Status, &year,
		&completionDate, &rating, &summary, &lastSync, &createdAt, &updatedAt,
	)
	if err != nil {
		return m, err
	}
	m.TmdbID = nullIntPtr(tmdbID)
	m.PosterURL = nullStrPtr(posterURL)
	m.CoverExpiryAt = nullStrPtr(coverExpiry)
	m.CoverLocalPath = nullStrPtr(coverLocal)
	m.PendingPush = pendingPush != 0
	m.Overview = nullStrPtr(overview)
	m.WikiURL = nullStrPtr(wikiURL)
	m.Year = nullIntPtr(year)
	m.CompletionDate = nullStrPtr(completionDate)
	m.Rating = nullFloatPtr(rating)
	m.Summary = nullStrPtr(summary)
	m.LastSyncAt = scanTimePtr(lastSync)
	m.CreatedAt = scanTime(createdAt)
	m.UpdatedAt = scanTime(updatedAt)
	return m, nil
}
