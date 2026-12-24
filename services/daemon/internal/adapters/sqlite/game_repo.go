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
	resolvedPlaytime := existing.PlaytimeForever
	if in.HasPlaytime && in.PlaytimeForever > resolvedPlaytime {
		resolvedPlaytime = in.PlaytimeForever
	}
	resolvedNotionPlaytime := existing.PlaytimeNotion
	if in.HasPlaytimeNotion {
		resolvedNotionPlaytime = in.PlaytimeNotion
	}
	resolvedStatus := existing.Status
	if in.Status != "" {
		if existing.Status == "Jugado" && in.Status == "Por Jugar" {
			resolvedStatus = "Jugado"
		} else {
			resolvedStatus = in.Status
		}
	}
	title := existing.Title
	if in.Title != "" {
		title = in.Title
	}
	pageID := existing.NotionPageID
	if in.NotionPageID != "" {
		pageID = in.NotionPageID
	}
	platform := existing.Platform
	if in.Platform != "" {
		platform = in.Platform
	}
	steamID := firstInt(in.SteamAppID, existing.SteamAppID)
	hltbMain := firstFloat(in.HltbMain, existing.HltbMain)
	hltbComp := firstFloat(in.HltbCompletionist, existing.HltbCompletionist)
	coverURL := domain.FirstNonNil(in.CoverURL, existing.CoverURL)
	coverExpiry := domain.FirstNonNil(in.CoverExpiryAt, existing.CoverExpiryAt)
	coverLocal := domain.FirstNonNil(in.CoverLocalPath, existing.CoverLocalPath)
	pending := existing.PendingPush
	if in.PendingPush != nil {
		pending = *in.PendingPush
	}
	rating := existing.Rating
	if in.HasRating {
		rating = in.Rating
	} else if rating == nil && in.Rating != nil {
		rating = in.Rating
	}
	finalGenres := existing.Genres
	if in.Genres != nil {
		finalGenres = *in.Genres
	}
	finalNotionGenres := existing.NotionGenres
	if in.NotionGenres != nil {
		finalNotionGenres = *in.NotionGenres
	}
	lastSync := existing.LastSyncAt
	if in.LastSyncAt != nil {
		lastSync = in.LastSyncAt
	}

	_, err = tx.ExecContext(ctx, `UPDATE "games" SET
		"notionPageId"=?, "title"=?, "cleanTitle"=?, "steamAppId"=?,
		"playtimeForever"=?, "playtimeNotion"=?, "hltbMain"=?, "hltbCompletionist"=?,
		"coverUrl"=?, "coverExpiryAt"=?, "coverLocalPath"=?, "pendingPush"=?,
		"genres"=?, "notionGenres"=?, "rating"=?, "completedAt"=?, "completionDate"=?,
		"userNotes"=?, "personalSummary"=?, "summary"=?, "link"=?, "platform"=?,
		"status"=?, "startDate"=?, "lastSyncAt"=?, "updatedAt"=?
		WHERE "id"=?`,
		pageID, title, clean, toNullInt(steamID),
		resolvedPlaytime, resolvedNotionPlaytime, toNullFloat(hltbMain), toNullFloat(hltbComp),
		toNullString(coverURL), toNullString(coverExpiry), toNullString(coverLocal), boolToInt(pending),
		finalGenres, finalNotionGenres, toNullFloat(rating),
		toNullString(domain.FirstNonNil(completedAt, existing.CompletedAt)),
		toNullString(domain.FirstNonNil(completionDate, existing.CompletionDate)),
		toNullString(domain.FirstNonNil(userNotes, existing.UserNotes)),
		toNullString(domain.FirstNonNil(personalSummary, existing.PersonalSummary)),
		toNullString(domain.FirstNonNil(summary, existing.Summary)),
		toNullString(domain.FirstNonNil(in.Link, existing.Link)),
		platform, resolvedStatus, toNullString(domain.FirstNonNil(in.StartDate, existing.StartDate)),
		toNullMillis(lastSync), nowMs, existing.ID)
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

func (r *GameRepo) Delete(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM "games" WHERE "id"=?`, id)
	return err
}
