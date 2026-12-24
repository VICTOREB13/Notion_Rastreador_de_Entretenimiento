package sqlite

import (
	"context"
	"database/sql"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

type DailyPlaytimeRepo struct{ db *sql.DB }

func NewDailyPlaytimeRepo(db *sql.DB) *DailyPlaytimeRepo { return &DailyPlaytimeRepo{db: db} }

func (r *DailyPlaytimeRepo) RecordPlaytime(ctx context.Context, date, gameID string, additionalMinutes int) (*domain.DailyPlaytime, error) {
	normDate := date
	if len(normDate) > 10 {
		normDate = normDate[:10]
	}
	nowMs := time.Now().UTC().UnixMilli()
	id := domain.NewID()
	_, err := r.db.ExecContext(ctx, `INSERT INTO "daily_playtime" ("id","date","gameId","minutes","createdAt","updatedAt")
		VALUES (?,?,?,?,?,?)
		ON CONFLICT("date","gameId") DO UPDATE SET
		"minutes" = "daily_playtime"."minutes" + excluded."minutes",
		"updatedAt" = excluded."updatedAt"`,
		id, normDate, gameID, additionalMinutes, nowMs, nowMs)
	if err != nil {
		return nil, err
	}
	var dp domain.DailyPlaytime
	var created, updated any
	err = r.db.QueryRowContext(ctx,
		`SELECT "id","date","gameId","minutes","createdAt","updatedAt" FROM "daily_playtime" WHERE "date"=? AND "gameId"=?`,
		normDate, gameID).Scan(&dp.ID, &dp.Date, &dp.GameID, &dp.Minutes, &created, &updated)
	if err != nil {
		return nil, err
	}
	dp.CreatedAt = scanTime(created)
	dp.UpdatedAt = scanTime(updated)
	return &dp, nil
}

func (r *DailyPlaytimeRepo) GetTimeSeries(ctx context.Context, days int) ([]domain.TimeSeriesPoint, error) {
	if days < 1 {
		days = 1
	}
	cutoff := domain.FormatLocalDate(time.Now().AddDate(0, 0, -days))
	rows, err := r.db.QueryContext(ctx,
		`SELECT "date", SUM("minutes") FROM "daily_playtime" WHERE "date" >= ? GROUP BY "date" ORDER BY "date" ASC`,
		cutoff)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.TimeSeriesPoint, 0)
	for rows.Next() {
		var date string
		var minutes int
		if err := rows.Scan(&date, &minutes); err != nil {
			return nil, err
		}
		hours := math.Round((float64(minutes)/60.0)*100) / 100
		out = append(out, domain.TimeSeriesPoint{Date: date, Hours: hours})
	}
	return out, rows.Err()
}
