package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

type SessionRepo struct{ db *sql.DB }

func NewSessionRepo(db *sql.DB) *SessionRepo { return &SessionRepo{db: db} }

func scanSessionWithGame(s scanner) (domain.GameSession, error) {
	var sess domain.GameSession
	var g domain.Game
	var sessSteam, gameSteam sql.NullInt64
	var endedAt any
	var isLive int
	var sessStarted, sessCreated, sessUpdated any
	var coverURL, coverExpiry, coverLocal sql.NullString
	err := s.Scan(
		&sess.ID, &sess.GameID, &sessSteam, &sessStarted, &endedAt,
		&sess.DurationMinutes, &isLive, &sessCreated, &sessUpdated,
		&g.ID, &g.Title, &gameSteam, &coverURL, &coverExpiry, &coverLocal, &g.Status, &g.PlaytimeForever, &g.NotionPageID,
	)
	if err != nil {
		return sess, err
	}
	sess.SteamAppID = nullIntPtr(sessSteam)
	sess.StartedAt = scanTime(sessStarted)
	sess.EndedAt = scanTimePtr(endedAt)
	sess.IsLive = isLive != 0
	sess.CreatedAt = scanTime(sessCreated)
	sess.UpdatedAt = scanTime(sessUpdated)
	g.SteamAppID = nullIntPtr(gameSteam)
	g.CoverURL = nullStrPtr(coverURL)
	g.CoverExpiryAt = nullStrPtr(coverExpiry)
	g.CoverLocalPath = nullStrPtr(coverLocal)
	sess.Game = &g
	return sess, nil
}

const sessionJoinSelect = `SELECT s."id", s."gameId", s."steamAppId", s."startedAt", s."endedAt",
	s."durationMinutes", s."isLive", s."createdAt", s."updatedAt",
	g."id", g."title", g."steamAppId", g."coverUrl", g."coverExpiryAt", g."coverLocalPath", g."status", g."playtimeForever", g."notionPageId"
	FROM "game_sessions" s INNER JOIN "games" g ON g."id" = s."gameId"`

func (r *SessionRepo) FindActiveSession(ctx context.Context) (*domain.GameSession, error) {
	row := r.db.QueryRowContext(ctx, sessionJoinSelect+` WHERE s."isLive" = 1 ORDER BY s."startedAt" DESC LIMIT 1`)
	sess, err := scanSessionWithGame(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &sess, nil
}

func (r *SessionRepo) findRaw(ctx context.Context, id string) (*domain.GameSession, error) {
	var sess domain.GameSession
	var steamID sql.NullInt64
	var started, ended, created, updated any
	var isLive int
	err := r.db.QueryRowContext(ctx,
		`SELECT "id","gameId","steamAppId","startedAt","endedAt","durationMinutes","isLive","createdAt","updatedAt" FROM "game_sessions" WHERE "id"=?`,
		id).Scan(&sess.ID, &sess.GameID, &steamID, &started, &ended, &sess.DurationMinutes, &isLive, &created, &updated)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	sess.SteamAppID = nullIntPtr(steamID)
	sess.StartedAt = scanTime(started)
	sess.EndedAt = scanTimePtr(ended)
	sess.IsLive = isLive != 0
	sess.CreatedAt = scanTime(created)
	sess.UpdatedAt = scanTime(updated)
	return &sess, nil
}

func (r *SessionRepo) StartSession(ctx context.Context, gameID string, steamAppID *int, startedAt time.Time) (*domain.GameSession, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	rows, err := tx.QueryContext(ctx, `SELECT "id", "startedAt" FROM "game_sessions" WHERE "isLive" = 1`)
	if err != nil {
		return nil, err
	}
	type orphan struct {
		id      string
		started time.Time
	}
	var orphans []orphan
	for rows.Next() {
		var id string
		var raw any
		if err := rows.Scan(&id, &raw); err != nil {
			rows.Close()
			return nil, err
		}
		orphans = append(orphans, orphan{id: id, started: scanTime(raw)})
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	endMs := startedAt.UTC().UnixMilli()
	nowMs := time.Now().UTC().UnixMilli()
	for _, o := range orphans {
		dur := int(math.Max(1, math.Round(startedAt.Sub(o.started).Minutes())))
		if _, err := tx.ExecContext(ctx,
			`UPDATE "game_sessions" SET "isLive"=0, "endedAt"=?, "durationMinutes"=?, "updatedAt"=? WHERE "id"=?`,
			endMs, dur, nowMs, o.id); err != nil {
			return nil, err
		}
	}

	id := domain.NewID()
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO "game_sessions" ("id","gameId","steamAppId","startedAt","endedAt","durationMinutes","isLive","createdAt","updatedAt")
		 VALUES (?,?,?,?,NULL,0,1,?,?)`,
		id, gameID, toNullInt(steamAppID), endMs, nowMs, nowMs); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return r.findRaw(ctx, id)
}

func (r *SessionRepo) CloseSession(ctx context.Context, sessionID string, endedAt time.Time, durationMinutes int) (*domain.GameSession, error) {
	sess, err := r.findRaw(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, fmt.Errorf("sesión %s no encontrada", sessionID)
	}
	dur := durationMinutes
	if dur <= 0 {
		dur = int(math.Max(1, math.Round(endedAt.Sub(sess.StartedAt).Minutes())))
	}
	nowMs := time.Now().UTC().UnixMilli()
	if _, err := r.db.ExecContext(ctx,
		`UPDATE "game_sessions" SET "endedAt"=?, "durationMinutes"=?, "isLive"=0, "updatedAt"=? WHERE "id"=?`,
		endedAt.UTC().UnixMilli(), dur, nowMs, sessionID); err != nil {
		return nil, err
	}
	return r.findRaw(ctx, sessionID)
}

func (r *SessionRepo) GetRecentSessions(ctx context.Context, limit int) ([]domain.GameSession, error) {
	if limit <= 0 {
		limit = 10
	}
	rows, err := r.db.QueryContext(ctx, sessionJoinSelect+` ORDER BY s."startedAt" DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.GameSession, 0)
	for rows.Next() {
		s, err := scanSessionWithGame(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (r *SessionRepo) TouchSession(ctx context.Context, sessionID string) error {
	_, err := r.db.ExecContext(ctx, `UPDATE "game_sessions" SET "updatedAt"=? WHERE "id"=?`,
		time.Now().UTC().UnixMilli(), sessionID)
	return err
}

func (r *SessionRepo) Delete(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM "game_sessions" WHERE "id"=?`, id)
	return err
}
