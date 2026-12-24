package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type GameRepo struct{ db *sql.DB }

func NewGameRepo(db *sql.DB) *GameRepo { return &GameRepo{db: db} }

func (r *GameRepo) findOne(ctx context.Context, where string, args ...any) (*domain.Game, error) {
	row := r.db.QueryRowContext(ctx, `SELECT `+gameColumns+` FROM "games" WHERE `+where+` LIMIT 1`, args...)
	g, err := scanGame(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &g, nil
}

func (r *GameRepo) FindByID(ctx context.Context, id string) (*domain.Game, error) {
	return r.findOne(ctx, `"id" = ?`, id)
}

func (r *GameRepo) FindByNotionPageID(ctx context.Context, notionPageID string) (*domain.Game, error) {
	return r.findOne(ctx, `"notionPageId" = ?`, notionPageID)
}

func (r *GameRepo) FindBySteamAppID(ctx context.Context, steamAppID int) (*domain.Game, error) {
	return r.findOne(ctx, `"steamAppId" = ?`, steamAppID)
}

func (r *GameRepo) FindByCleanTitle(ctx context.Context, cleanTitle string) (*domain.Game, error) {
	return r.findOne(ctx, `"cleanTitle" = ?`, domain.CleanGameTitle(cleanTitle))
}

func (r *GameRepo) Upsert(ctx context.Context, in ports.GameUpsert) (*domain.Game, error) {
	clean := domain.CleanGameTitle(in.CleanTitle)
	if clean == "" {
		clean = domain.CleanGameTitle(in.Title)
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	existing, err := findGameTx(ctx, tx, in, clean)
	if err != nil {
		return nil, err
	}
	nowMs := time.Now().UTC().UnixMilli()

	if existing == nil {
		completedAt := domain.FirstNonNil(in.CompletedAt, in.CompletionDate)
		completionDate := domain.FirstNonNil(in.CompletionDate, in.CompletedAt)
		userNotes := domain.FirstNonNil(in.UserNotes, in.PersonalSummary, in.Summary)
		personalSummary := domain.FirstNonNil(in.PersonalSummary, in.UserNotes, in.Summary)
		summary := domain.FirstNonNil(in.Summary, in.PersonalSummary, in.UserNotes)
		genres := "[]"
		if in.Genres != nil && *in.Genres != "" {
			genres = *in.Genres
		} else if in.NotionGenres != nil && *in.NotionGenres != "" {
			genres = *in.NotionGenres
		}
		notionGenres := genres
		if in.NotionGenres != nil && *in.NotionGenres != "" {
			notionGenres = *in.NotionGenres
		}
		id := domain.NewID()
		platform := in.Platform
		if platform == "" {
			platform = "PC"
		}
		status := in.Status
		if status == "" {
			status = "Por Jugar"
		}
		_, err := tx.ExecContext(ctx, `INSERT INTO "games" (`+gameColumns+`) VALUES (
			?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
		)`, id, in.NotionPageID, in.Title, clean, toNullInt(in.SteamAppID),
			in.PlaytimeForever, in.PlaytimeNotion, toNullFloat(in.HltbMain), toNullFloat(in.HltbCompletionist),
			toNullString(in.CoverURL), toNullString(in.CoverExpiryAt), toNullString(in.CoverLocalPath),
			boolToInt(in.PendingPush != nil && *in.PendingPush),
			genres, notionGenres, toNullFloat(in.Rating),
			toNullString(completedAt), toNullString(completionDate),
			toNullString(userNotes), toNullString(personalSummary), toNullString(summary),
			toNullString(in.Link), platform, status, toNullString(in.StartDate),
			toNullMillis(in.LastSyncAt), nowMs, nowMs)
		if err != nil {
			return nil, err
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		return r.FindByID(ctx, id)
	}

	if err := coalesceGameDuplicates(ctx, tx, existing, in, clean); err != nil {
		return nil, err
	}
	st := resolveGameUpdate(existing, in)
	_, err = tx.ExecContext(ctx, `UPDATE "games" SET
		"notionPageId"=?, "title"=?, "cleanTitle"=?, "steamAppId"=?,
		"playtimeForever"=?, "playtimeNotion"=?, "hltbMain"=?, "hltbCompletionist"=?,
		"coverUrl"=?, "coverExpiryAt"=?, "coverLocalPath"=?, "pendingPush"=?,
		"genres"=?, "notionGenres"=?, "rating"=?, "completedAt"=?, "completionDate"=?,
		"userNotes"=?, "personalSummary"=?, "summary"=?, "link"=?, "platform"=?,
		"status"=?, "startDate"=?, "lastSyncAt"=?, "updatedAt"=?
		WHERE "id"=?`,
		st.pageID, st.title, clean, toNullInt(st.steamID),
		st.playtimeForever, st.playtimeNotion, toNullFloat(st.hltbMain), toNullFloat(st.hltbComp),
		toNullString(st.coverURL), toNullString(st.coverExpiry), toNullString(st.coverLocal), boolToInt(st.pending),
		st.genres, st.notionGenres, toNullFloat(st.rating),
		toNullString(st.completedAt), toNullString(st.completionDate),
		toNullString(st.userNotes), toNullString(st.personalSummary), toNullString(st.summary),
		toNullString(st.link), st.platform, st.status, toNullString(st.startDate),
		st.lastSync, nowMs, existing.ID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return r.FindByID(ctx, existing.ID)
}

func (r *GameRepo) List(ctx context.Context, filter ports.GameFilter) ([]domain.Game, int, error) {
	var conds []string
	var args []any
	if filter.Status != "" {
		conds = append(conds, `"status" = ?`)
		args = append(args, filter.Status)
	}
	if filter.Search != "" {
		conds = append(conds, `"title" LIKE ?`)
		args = append(args, "%"+strings.TrimSpace(filter.Search)+"%")
	}
	where := ""
	if len(conds) > 0 {
		where = " WHERE " + strings.Join(conds, " AND ")
	}
	var total int
	if err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM "games"`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	query := `SELECT ` + gameColumns + ` FROM "games"` + where + ` ORDER BY "title" ASC`
	if !filter.All {
		limit := filter.Limit
		if limit <= 0 {
			limit = 50
		}
		query += ` LIMIT ? OFFSET ?`
		args = append(args, limit, max(0, filter.Offset))
	}
	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := make([]domain.Game, 0)
	for rows.Next() {
		g, err := scanGame(rows)
		if err != nil {
			return nil, 0, err
		}
		items = append(items, g)
	}
	return items, total, rows.Err()
}

func (r *GameRepo) UpdatePlaytime(ctx context.Context, id string, playtimeForever float64, playtimeNotion *float64) (*domain.Game, error) {
	nowMs := time.Now().UTC().UnixMilli()
	if playtimeNotion != nil {
		floorMs := int64(math.Floor(float64(nowMs)/60000.0) * 60000.0)
		_, err := r.db.ExecContext(ctx,
			`UPDATE "games" SET "playtimeForever"=?, "playtimeNotion"=?, "lastSyncAt"=?, "updatedAt"=? WHERE "id"=?`,
			playtimeForever, *playtimeNotion, floorMs, nowMs, id)
		if err != nil {
			return nil, err
		}
	} else {
		_, err := r.db.ExecContext(ctx,
			`UPDATE "games" SET "playtimeForever"=?, "updatedAt"=? WHERE "id"=?`,
			playtimeForever, nowMs, id)
		if err != nil {
			return nil, err
		}
	}
	return r.FindByID(ctx, id)
}

func (r *GameRepo) UpdateStatus(ctx context.Context, id string, status string) (*domain.Game, error) {
	_, err := r.db.ExecContext(ctx,
		`UPDATE "games" SET "status"=?, "updatedAt"=? WHERE "id"=?`,
		status, time.Now().UTC().UnixMilli(), id)
	if err != nil {
		return nil, err
	}
	return r.FindByID(ctx, id)
}

func (r *GameRepo) UpdateCoverCache(ctx context.Context, id string, coverURL, localPath, expiryAt *string) error {
	_, err := r.db.ExecContext(ctx,
		`UPDATE "games" SET "coverUrl"=COALESCE(?, "coverUrl"), "coverLocalPath"=?, "coverExpiryAt"=?, "updatedAt"=? WHERE "id"=?`,
		toNullString(coverURL), toNullString(localPath), toNullString(expiryAt), time.Now().UTC().UnixMilli(), id)
	return err
}

func (r *GameRepo) SetPendingPush(ctx context.Context, id string, pending bool) error {
	_, err := r.db.ExecContext(ctx,
		`UPDATE "games" SET "pendingPush"=?, "updatedAt"=? WHERE "id"=?`,
		boolToInt(pending), time.Now().UTC().UnixMilli(), id)
	return err
}

func (r *GameRepo) Delete(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM "games" WHERE "id"=?`, id)
	return err
}
