package sqlite

import (
	"context"
	"database/sql"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func coalesceMovieDuplicates(ctx context.Context, tx *sql.Tx, existing *domain.Movie, in ports.MovieUpsert, clean string) error {
	var conds []string
	args := []any{existing.ID}
	if in.TmdbID != nil {
		conds = append(conds, `"tmdbId" = ?`)
		args = append(args, *in.TmdbID)
	}
	if clean != "" {
		conds = append(conds, `"cleanTitle" = ?`)
		args = append(args, clean)
	}
	if len(conds) == 0 {
		return nil
	}
	rows, err := tx.QueryContext(ctx, `SELECT `+movieColumns+` FROM "movies" WHERE "id" != ? AND (`+strings.Join(conds, " OR ")+`)`, args...)
	if err != nil {
		return err
	}
	effectiveID := existing.NotionPageID
	if in.NotionPageID != "" && existing.NotionPageID == "" {
		effectiveID = in.NotionPageID
	}
	var dups []domain.Movie
	for rows.Next() {
		d, err := scanMovie(rows)
		if err != nil {
			rows.Close()
			return err
		}
		if d.NotionPageID != "" && effectiveID == "" {
			continue
		}
		if effectiveID != "" && d.NotionPageID != "" && effectiveID != d.NotionPageID {
			continue
		}
		dups = append(dups, d)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	for _, dup := range dups {
		existing.TmdbID = firstInt(existing.TmdbID, dup.TmdbID)
		existing.PosterURL = domain.FirstNonNil(existing.PosterURL, dup.PosterURL)
		existing.CoverLocalPath = domain.FirstNonNil(existing.CoverLocalPath, dup.CoverLocalPath)
		existing.CoverExpiryAt = domain.FirstNonNil(existing.CoverExpiryAt, dup.CoverExpiryAt)
		existing.Overview = domain.FirstNonNil(existing.Overview, dup.Overview)
		existing.WikiURL = domain.FirstNonNil(existing.WikiURL, dup.WikiURL)
		existing.Year = firstInt(existing.Year, dup.Year)
		existing.CompletionDate = domain.FirstNonNil(existing.CompletionDate, dup.CompletionDate)
		existing.Rating = firstFloat(existing.Rating, dup.Rating)
		existing.Summary = domain.FirstNonNil(existing.Summary, dup.Summary)
		if _, err := tx.ExecContext(ctx, `DELETE FROM "movies" WHERE "id"=?`, dup.ID); err != nil {
			return err
		}
	}
	return nil
}
