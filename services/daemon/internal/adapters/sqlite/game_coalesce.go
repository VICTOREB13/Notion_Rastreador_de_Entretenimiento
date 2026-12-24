package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func firstInt(a, b *int) *int {
	if a != nil {
		return a
	}
	return b
}

func firstFloat(a, b *float64) *float64 {
	if a != nil {
		return a
	}
	return b
}

func isRealNotionPageID(pageID string) bool {
	return pageID != "" && !strings.HasPrefix(pageID, "steam-auto-")
}

func sameOrReplaceableNotionID(existingID, incomingID string) bool {
	if existingID == incomingID {
		return true
	}
	return !isRealNotionPageID(existingID) || !isRealNotionPageID(incomingID)
}

func findGameTx(ctx context.Context, tx *sql.Tx, in ports.GameUpsert, clean string) (*domain.Game, error) {
	query := func(where string, args ...any) (*domain.Game, error) {
		g, err := scanGame(tx.QueryRowContext(ctx, `SELECT `+gameColumns+` FROM "games" WHERE `+where+` LIMIT 1`, args...))
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		return &g, nil
	}
	if in.NotionPageID != "" {
		if g, err := query(`"notionPageId" = ?`, in.NotionPageID); err != nil || g != nil {
			return g, err
		}
	}
	if in.SteamAppID != nil {
		if isRealNotionPageID(in.NotionPageID) {
			if g, err := query(`"steamAppId" = ? AND ("notionPageId" = '' OR "notionPageId" LIKE 'steam-auto-%')`, *in.SteamAppID); err != nil || g != nil {
				return g, err
			}
		} else if g, err := query(`"steamAppId" = ?`, *in.SteamAppID); err != nil || g != nil {
			return g, err
		}
	}
	if clean != "" {
		var g *domain.Game
		var err error
		switch {
		case isRealNotionPageID(in.NotionPageID) && in.SteamAppID != nil:
			g, err = query(`"cleanTitle" = ? AND ("steamAppId" IS NULL OR "steamAppId" = ?) AND ("notionPageId" = '' OR "notionPageId" LIKE 'steam-auto-%')`, clean, *in.SteamAppID)
		case isRealNotionPageID(in.NotionPageID):
			g, err = query(`"cleanTitle" = ? AND ("notionPageId" = '' OR "notionPageId" LIKE 'steam-auto-%')`, clean)
		case in.SteamAppID != nil:
			g, err = query(`"cleanTitle" = ? AND ("steamAppId" IS NULL OR "steamAppId" = ?)`, clean, *in.SteamAppID)
		default:
			g, err = query(`"cleanTitle" = ?`, clean)
		}
		if err != nil {
			return nil, err
		}
		if g != nil && sameOrReplaceableNotionID(g.NotionPageID, in.NotionPageID) {
			return g, nil
		}
	}
	return nil, nil
}

// coalesceGameDuplicates consolida duplicados sin fusionar ni borrar filas con distintos notionPageId activos.
func coalesceGameDuplicates(ctx context.Context, tx *sql.Tx, existing *domain.Game, in ports.GameUpsert, clean string) error {
	var conds []string
	var args []any
	args = append(args, existing.ID)
	if in.SteamAppID != nil {
		conds = append(conds, `"steamAppId" = ?`)
		args = append(args, *in.SteamAppID)
	}
	if clean != "" {
		if in.SteamAppID != nil {
			conds = append(conds, `("cleanTitle" = ? AND ("steamAppId" IS NULL OR "steamAppId" = ?))`)
			args = append(args, clean, *in.SteamAppID)
		} else {
			conds = append(conds, `("cleanTitle" = ? AND "steamAppId" IS NULL)`)
			args = append(args, clean)
		}
	}
	if len(conds) == 0 {
		return nil
	}
	rows, err := tx.QueryContext(ctx, `SELECT `+gameColumns+` FROM "games" WHERE "id" != ? AND (`+strings.Join(conds, " OR ")+`)`, args...)
	if err != nil {
		return err
	}
	effectiveID := existing.NotionPageID
	if in.NotionPageID != "" && (isRealNotionPageID(in.NotionPageID) || !isRealNotionPageID(existing.NotionPageID)) {
		effectiveID = in.NotionPageID
	}
	var dups []domain.Game
	for rows.Next() {
		d, err := scanGame(rows)
		if err != nil {
			rows.Close()
			return err
		}
		if isRealNotionPageID(d.NotionPageID) && !isRealNotionPageID(effectiveID) {
			continue
		}
		if !sameOrReplaceableNotionID(effectiveID, d.NotionPageID) {
			continue
		}
		dups = append(dups, d)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	for _, dup := range dups {
		existing.SteamAppID = firstInt(existing.SteamAppID, dup.SteamAppID)
		existing.Rating = firstFloat(existing.Rating, dup.Rating)
		existing.CompletedAt = domain.FirstNonNil(existing.CompletedAt, dup.CompletedAt)
		existing.CompletionDate = domain.FirstNonNil(existing.CompletionDate, dup.CompletionDate)
		existing.CoverURL = domain.FirstNonNil(existing.CoverURL, dup.CoverURL)
		existing.CoverLocalPath = domain.FirstNonNil(existing.CoverLocalPath, dup.CoverLocalPath)
		existing.CoverExpiryAt = domain.FirstNonNil(existing.CoverExpiryAt, dup.CoverExpiryAt)
		existing.HltbMain = firstFloat(existing.HltbMain, dup.HltbMain)
		existing.HltbCompletionist = firstFloat(existing.HltbCompletionist, dup.HltbCompletionist)
		existing.UserNotes = domain.FirstNonNil(existing.UserNotes, dup.UserNotes)
		existing.Summary = domain.FirstNonNil(existing.Summary, dup.Summary)
		existing.PersonalSummary = domain.FirstNonNil(existing.PersonalSummary, dup.PersonalSummary)
		existing.Link = domain.FirstNonNil(existing.Link, dup.Link)
		if dup.PlaytimeForever > existing.PlaytimeForever {
			existing.PlaytimeForever = dup.PlaytimeForever
		}
		if _, err := tx.ExecContext(ctx, `UPDATE "game_sessions" SET "gameId"=? WHERE "gameId"=?`, existing.ID, dup.ID); err != nil {
			return err
		}
		if err := migrateDailyPlaytime(ctx, tx, dup.ID, existing.ID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM "games" WHERE "id"=?`, dup.ID); err != nil {
			return err
		}
	}
	return nil
}

func migrateDailyPlaytime(ctx context.Context, tx *sql.Tx, fromGameID, toGameID string) error {
	rows, err := tx.QueryContext(ctx, `SELECT "id", "date", "minutes" FROM "daily_playtime" WHERE "gameId"=?`, fromGameID)
	if err != nil {
		return err
	}
	type dpRow struct {
		id      string
		date    string
		minutes int
	}
	var list []dpRow
	for rows.Next() {
		var r dpRow
		if err := rows.Scan(&r.id, &r.date, &r.minutes); err != nil {
			rows.Close()
			return err
		}
		list = append(list, r)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	for _, dp := range list {
		var targetID string
		var targetMinutes int
		err := tx.QueryRowContext(ctx, `SELECT "id", "minutes" FROM "daily_playtime" WHERE "date"=? AND "gameId"=?`, dp.date, toGameID).
			Scan(&targetID, &targetMinutes)
		if err == nil {
			if _, err := tx.ExecContext(ctx, `UPDATE "daily_playtime" SET "minutes"=? WHERE "id"=?`, targetMinutes+dp.minutes, targetID); err != nil {
				return err
			}
			if _, err := tx.ExecContext(ctx, `DELETE FROM "daily_playtime" WHERE "id"=?`, dp.id); err != nil {
				return err
			}
		} else if errors.Is(err, sql.ErrNoRows) {
			if _, err := tx.ExecContext(ctx, `UPDATE "daily_playtime" SET "gameId"=? WHERE "id"=?`, toGameID, dp.id); err != nil {
				return err
			}
		} else {
			return err
		}
	}
	return nil
}
