package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type MovieRepo struct{ db *sql.DB }

func NewMovieRepo(db *sql.DB) *MovieRepo { return &MovieRepo{db: db} }

func (r *MovieRepo) findOne(ctx context.Context, where string, args ...any) (*domain.Movie, error) {
	m, err := scanMovie(r.db.QueryRowContext(ctx, `SELECT `+movieColumns+` FROM "movies" WHERE `+where+` LIMIT 1`, args...))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &m, nil
}

func (r *MovieRepo) FindByID(ctx context.Context, id string) (*domain.Movie, error) {
	return r.findOne(ctx, `"id" = ?`, id)
}

func (r *MovieRepo) FindByNotionPageID(ctx context.Context, notionPageID string) (*domain.Movie, error) {
	return r.findOne(ctx, `"notionPageId" = ?`, notionPageID)
}

func (r *MovieRepo) FindByTmdbID(ctx context.Context, tmdbID int) (*domain.Movie, error) {
	return r.findOne(ctx, `"tmdbId" = ?`, tmdbID)
}

func (r *MovieRepo) FindByCleanTitle(ctx context.Context, cleanTitle string) (*domain.Movie, error) {
	return r.findOne(ctx, `"cleanTitle" = ?`, domain.CleanGameTitle(cleanTitle))
}

func (r *MovieRepo) Upsert(ctx context.Context, in ports.MovieUpsert) (*domain.Movie, error) {
	clean := domain.CleanGameTitle(in.CleanTitle)
	if clean == "" {
		clean = domain.CleanMovieTitle(in.Title, in.Year)
	}
	genres := "[]"
	if in.Genres != nil && *in.Genres != "" {
		genres = *in.Genres
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	findTx := func(where string, args ...any) (*domain.Movie, error) {
		m, err := scanMovie(tx.QueryRowContext(ctx, `SELECT `+movieColumns+` FROM "movies" WHERE `+where+` LIMIT 1`, args...))
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		return &m, nil
	}
	sameOrReplaceable := func(existingID, incomingID string) bool {
		return existingID == "" || incomingID == "" || existingID == incomingID
	}

	var existing *domain.Movie
	if in.NotionPageID != "" {
		existing, err = findTx(`"notionPageId"=?`, in.NotionPageID)
		if err != nil {
			return nil, err
		}
	}
	if existing == nil && in.TmdbID != nil {
		cand, cerr := findTx(`"tmdbId"=?`, *in.TmdbID)
		if cerr != nil {
			return nil, cerr
		}
		if cand != nil && sameOrReplaceable(cand.NotionPageID, in.NotionPageID) {
			existing = cand
		}
	}
	if existing == nil && clean != "" {
		cand, cerr := findTx(`"cleanTitle"=?`, clean)
		if cerr != nil {
			return nil, cerr
		}
		if cand != nil && sameOrReplaceable(cand.NotionPageID, in.NotionPageID) {
			existing = cand
		}
	}

	nowMs := time.Now().UTC().UnixMilli()
	if existing == nil {
		id := domain.NewID()
		status := in.Status
		if status == "" {
			status = "Por Ver"
		}
		_, err := tx.ExecContext(ctx, `INSERT INTO "movies" (`+movieColumns+`) VALUES (
			?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
		)`, id, in.NotionPageID, in.Title, clean, toNullInt(in.TmdbID), toNullString(in.PosterURL),
			toNullString(in.CoverExpiryAt), toNullString(in.CoverLocalPath),
			boolToInt(in.PendingPush != nil && *in.PendingPush),
			toNullString(in.Overview), genres, toNullString(in.WikiURL), status, toNullInt(in.Year),
			toNullString(in.CompletionDate), toNullFloat(in.Rating), toNullString(in.Summary),
			toNullMillis(in.LastSyncAt), nowMs, nowMs)
		if err != nil {
			return nil, err
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		return r.FindByID(ctx, id)
	}

	if err := coalesceMovieDuplicates(ctx, tx, existing, in, clean); err != nil {
		return nil, err
	}
	title := existing.Title
	if in.Title != "" {
		title = in.Title
	}
	pageID := existing.NotionPageID
	if in.NotionPageID != "" {
		pageID = in.NotionPageID
	}
	pending := existing.PendingPush
	if in.PendingPush != nil {
		pending = *in.PendingPush
	}
	lastSync := existing.LastSyncAt
	if in.LastSyncAt != nil {
		lastSync = in.LastSyncAt
	}

	var tmdbID *int
	var posterURL, coverExpiry, coverLocal, overview, wikiURL, compDate, summary *string
	var finalGenres, status string
	var year *int
	var rating *float64

	if in.AuthoritativeReplace {
		tmdbID = firstInt(in.TmdbID, existing.TmdbID)
		posterURL = in.PosterURL
		if in.PosterURL == nil || existing.PosterURL == nil || *in.PosterURL != *existing.PosterURL {
			coverExpiry = in.CoverExpiryAt
			coverLocal = in.CoverLocalPath
		} else {
			coverExpiry = domain.FirstNonNil(in.CoverExpiryAt, existing.CoverExpiryAt)
			coverLocal = domain.FirstNonNil(in.CoverLocalPath, existing.CoverLocalPath)
		}
		if in.PendingPush == nil {
			pending = false
		}
		overview = in.Overview
		finalGenres = genres
		wikiURL = in.WikiURL
		status = in.Status
		if status == "" {
			status = "Por Ver"
		}
		year = in.Year
		compDate = in.CompletionDate
		rating = in.Rating
		summary = in.Summary
	} else {
		tmdbID = firstInt(in.TmdbID, existing.TmdbID)
		posterURL = domain.FirstNonNil(in.PosterURL, existing.PosterURL)
		coverExpiry = domain.FirstNonNil(in.CoverExpiryAt, existing.CoverExpiryAt)
		coverLocal = domain.FirstNonNil(in.CoverLocalPath, existing.CoverLocalPath)
		overview = domain.FirstNonNil(in.Overview, existing.Overview)
		finalGenres = existing.Genres
		if in.Genres != nil {
			finalGenres = *in.Genres
		}
		wikiURL = domain.FirstNonNil(in.WikiURL, existing.WikiURL)
		status = existing.Status
		if in.Status != "" {
			status = in.Status
		}
		year = firstInt(in.Year, existing.Year)
		compDate = domain.FirstNonNil(in.CompletionDate, existing.CompletionDate)
		rating = existing.Rating
		if in.HasRating {
			rating = in.Rating
		} else if rating == nil && in.Rating != nil {
			rating = in.Rating
		}
		summary = domain.FirstNonNil(in.Summary, existing.Summary)
	}

	_, err = tx.ExecContext(ctx, `UPDATE "movies" SET
		"notionPageId"=?, "title"=?, "cleanTitle"=?, "tmdbId"=?, "posterUrl"=?,
		"coverExpiryAt"=?, "coverLocalPath"=?, "pendingPush"=?, "overview"=?,
		"genres"=?, "wikiUrl"=?, "status"=?, "year"=?, "completionDate"=?,
		"rating"=?, "summary"=?, "lastSyncAt"=?, "updatedAt"=?
		WHERE "id"=?`,
		pageID, title, clean, toNullInt(tmdbID),
		toNullString(posterURL), toNullString(coverExpiry), toNullString(coverLocal),
		boolToInt(pending), toNullString(overview),
		finalGenres, toNullString(wikiURL), status, toNullInt(year),
		toNullString(compDate), toNullFloat(rating), toNullString(summary),
		toNullMillis(lastSync), nowMs, existing.ID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return r.FindByID(ctx, existing.ID)
}

func (r *MovieRepo) List(ctx context.Context, filter ports.MovieFilter) ([]domain.Movie, int, error) {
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
	if filter.Year != nil {
		conds = append(conds, `"year" = ?`)
		args = append(args, *filter.Year)
	}
	where := ""
	if len(conds) > 0 {
		where = " WHERE " + strings.Join(conds, " AND ")
	}
	var total int
	if err := r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM "movies"`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	query := `SELECT ` + movieColumns + ` FROM "movies"` + where + ` ORDER BY "title" ASC`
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
	items := make([]domain.Movie, 0)
	for rows.Next() {
		m, err := scanMovie(rows)
		if err != nil {
			return nil, 0, err
		}
		items = append(items, m)
	}
	return items, total, rows.Err()
}

func (r *MovieRepo) UpdateStatus(ctx context.Context, id string, status string) (*domain.Movie, error) {
	nowMs := time.Now().UTC().UnixMilli()
	_, err := r.db.ExecContext(ctx,
		`UPDATE "movies" SET "status"=?, "lastSyncAt"=?, "updatedAt"=? WHERE "id"=?`,
		status, nowMs, nowMs, id)
	if err != nil {
		return nil, err
	}
	return r.FindByID(ctx, id)
}

func (r *MovieRepo) UpdateCoverCache(ctx context.Context, id string, posterURL, localPath, expiryAt *string) error {
	_, err := r.db.ExecContext(ctx,
		`UPDATE "movies" SET "posterUrl"=COALESCE(?, "posterUrl"), "coverLocalPath"=?, "coverExpiryAt"=?, "updatedAt"=? WHERE "id"=?`,
		toNullString(posterURL), toNullString(localPath), toNullString(expiryAt), time.Now().UTC().UnixMilli(), id)
	return err
}

func (r *MovieRepo) Delete(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM "movies" WHERE "id"=?`, id)
	return err
}
