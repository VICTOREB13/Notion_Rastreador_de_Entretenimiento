package sync

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const watermarkLookback = 2 * time.Minute

type GameSyncStats struct {
	Processed      int `json:"processed"`
	Updated        int `json:"updated"`
	Created        int `json:"created"`
	Deleted        int `json:"deleted"`
	BlocksRead     int `json:"blocksRead"`
	Errors         int `json:"errors"`
	GamesProcessed int `json:"gamesProcessed"`
	GamesUpdated   int `json:"gamesUpdated"`
	GamesCreated   int `json:"gamesCreated"`
	GamesDeleted   int `json:"gamesDeleted"`
	DurationMs     int `json:"durationMs"`
}

type MovieSyncStats struct {
	Processed       int `json:"processed"`
	Updated         int `json:"updated"`
	Created         int `json:"created"`
	Deleted         int `json:"deleted"`
	BlocksRead      int `json:"blocksRead"`
	Errors          int `json:"errors"`
	MoviesProcessed int `json:"moviesProcessed"`
	MoviesUpdated   int `json:"moviesUpdated"`
	MoviesCreated   int `json:"moviesCreated"`
	MoviesDeleted   int `json:"moviesDeleted"`
	DurationMs      int `json:"durationMs"`
}

// NotionSyncService reconcilia Notion (SSoT autoritativa) -> SQLite con lookback de 2 min, reseñas de bloques y caché S3.
type NotionSyncService struct {
	notion        ports.NotionClient
	games         ports.GameRepo
	movies        ports.MovieRepo
	cache         ports.CoverCache
	broadcaster   ports.EventBroadcaster
	gamesDBID     string
	moviesDBID    string
	lastGameSync  time.Time
	lastMovieSync time.Time
}

func NewNotionSyncService(notion ports.NotionClient, games ports.GameRepo, movies ports.MovieRepo, broadcaster ports.EventBroadcaster, gamesDBID, moviesDBID string) *NotionSyncService {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &NotionSyncService{notion: notion, games: games, movies: movies, broadcaster: broadcaster, gamesDBID: gamesDBID, moviesDBID: moviesDBID}
}

func (s *NotionSyncService) WithCoverCache(cache ports.CoverCache) *NotionSyncService {
	s.cache = cache
	return s
}

func (s *NotionSyncService) IsConfigured() bool {
	return s.notion != nil && (s.gamesDBID != "" || s.moviesDBID != "")
}

func isReplaceableGame(g *domain.Game) bool {
	return g != nil && (g.NotionPageID == "" || strings.HasPrefix(g.NotionPageID, "steam-auto-"))
}

func (s *NotionSyncService) SyncGames(ctx context.Context, forceFullSync bool) (GameSyncStats, error) {
	return s.syncGamesExcluding(ctx, forceFullSync, nil)
}

func (s *NotionSyncService) syncGamesExcluding(ctx context.Context, forceFullSync bool, pushedEditedAt map[string]time.Time) (GameSyncStats, error) {
	start := time.Now()
	stats := GameSyncStats{}
	if s.gamesDBID == "" || s.notion == nil {
		return stats, nil
	}
	var pages []ports.NotionPageDelta
	var err error
	if !forceFullSync && !s.lastGameSync.IsZero() {
		pages, err = s.notion.FetchModifiedPages(ctx, s.gamesDBID, s.lastGameSync.Add(-watermarkLookback))
	} else {
		pages, err = s.notion.FetchAllPages(ctx, s.gamesDBID)
	}
	if err != nil {
		return stats, err
	}
	now := time.Now().UTC()
	for _, page := range pages {
		// Omitir únicamente réplicas estrictamente anteriores a la confirmación reciente de UpdatePage.
		if !forceFullSync && pushedEditedAt != nil {
			if pushedAt, ok := pushedEditedAt[page.ID]; ok {
				if pageEdit, perr := time.Parse(time.RFC3339Nano, page.LastEditedTime); perr == nil && pageEdit.Before(pushedAt) {
					continue
				}
			}
		}
		if err := s.syncSingleGamePage(ctx, page, forceFullSync, now, &stats); err != nil {
			stats.Errors++
			slog.Warn("notion_sync_game_page_error", "pageId", page.ID, "error", err)
		}
	}
	s.lastGameSync = now
	stats.Processed = stats.GamesProcessed
	stats.Updated = stats.GamesUpdated
	stats.Created = stats.GamesCreated
	stats.Deleted = stats.GamesDeleted
	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.GamesUpdated+stats.GamesCreated+stats.GamesDeleted > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{
			"entity": "games", "updated": stats.GamesUpdated, "created": stats.GamesCreated, "deleted": stats.GamesDeleted,
		})
	}
	return stats, nil
}

func (s *NotionSyncService) syncSingleGamePage(ctx context.Context, page ports.NotionPageDelta, forceFullSync bool, now time.Time, stats *GameSyncStats) error {
	if page.Archived {
		if existing, err := s.games.FindByNotionPageID(ctx, page.ID); err != nil {
			return err
		} else if existing != nil {
			if err := s.games.Delete(ctx, existing.ID); err != nil {
				return err
			}
			stats.GamesDeleted++
		}
		return nil
	}
	title := extractTitle(page.Properties)
	if title == "" {
		return nil
	}
	stats.GamesProcessed++
	clean := domain.CleanGameTitle(title)
	existing, err := s.games.FindByNotionPageID(ctx, page.ID)
	if err != nil {
		return err
	}
	if existing == nil && clean != "" {
		if cand, err := s.games.FindByCleanTitle(ctx, clean); err == nil && isReplaceableGame(cand) {
			existing = cand
		}
	}
	// No pisar cambios Steam locales pendientes de empuje hacia Notion.
	if existing != nil && existing.PendingPush {
		return nil
	}

	editedAt, err := time.Parse(time.RFC3339Nano, page.LastEditedTime)
	if err != nil {
		editedAt = now
	}
	editedChanged := existing == nil || existing.LastSyncAt == nil || editedAt.After(*existing.LastSyncAt)
	coverRef := domain.ExtractNotionCover(page.Properties, page.Cover, page.Icon)
	coverPtr := optStr(coverRef.URL)
	coverNeedsRefresh := s.cache != nil && existing != nil &&
		needsCoverRefresh(existing.CoverURL, existing.CoverExpiryAt, existing.CoverLocalPath, coverRef, now)

	// En sync incremental, salta si no cambió y la frontera >= 60s y la caché está sana.
	if existing != nil && !forceFullSync && !editedChanged && !isWithin60s(editedAt, *existing.LastSyncAt) && !coverNeedsRefresh {
		return nil
	}

	var steamID *int
	if n := extractNumber(page.Properties, steamIDAliases...); n != nil && *n > 0 {
		v := int(*n)
		steamID = &v
	}
	playtimeNotion := 0.0
	if n := extractNumber(page.Properties, playtimeAliases...); n != nil {
		playtimeNotion = *n
	}
	hltbMain := extractNumber(page.Properties, hltbMainAliases...)
	hltbComp := extractNumber(page.Properties, hltbCompAliases...)
	genres := extractMultiSelect(page.Properties, genreAliases...)
	link := extractURL(page.Properties, linkAliases...)
	platform := extractSelect(page.Properties, "PC", platformAliases...)
	status := extractSelect(page.Properties, "Por Jugar", statusAliases...)
	startDate := extractDate(page.Properties, false, startDateAliases...)
	compDate := extractDate(page.Properties, true, gameDateAliases...)
	rating := extractRating(page.Properties, ratingAliases...)
	summary := extractSummary(page.Properties, reviewAliases...)

	// Leer cuerpo de página (blocks.children) solo si reseña vacía y (nueva || editedChanged || forceFullSync).
	blocksFetched := false
	if summary == nil && (existing == nil || editedChanged || forceFullSync) {
		blocks, berr := s.notion.FetchPageBlocks(ctx, page.ID)
		if berr != nil {
			stats.Errors++
			slog.Warn("notion_fetch_blocks_failed", "entity", "games", "pageId", page.ID, "error", berr)
		} else {
			blocksFetched = true
			stats.BlocksRead += len(blocks)
			summary = formatBlocksText(blocks)
		}
	}
	userNotes, personalSummary, finalSummary := summary, summary, summary
	if summary == nil && existing != nil && !blocksFetched {
		userNotes = existing.UserNotes
		personalSummary = existing.PersonalSummary
		finalSummary = existing.Summary
	}

	incoming := gameIncoming{
		title: title, platform: platform, status: status, playtimeNotion: playtimeNotion,
		steamAppID: steamID, hltbMain: hltbMain, hltbComp: hltbComp, rating: rating,
		coverURL: coverPtr, link: link, startDate: startDate, completionDate: compDate,
		userNotes: userNotes, personalSummary: personalSummary, summary: finalSummary, genres: genres,
	}
	diff := existing == nil || hasGameDiff(existing, incoming)
	if existing != nil && !diff && !coverNeedsRefresh {
		return nil
	}

	genresJSON := marshalGenres(genres)
	saved, err := s.games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: page.ID, Title: title, CleanTitle: clean, SteamAppID: steamID,
		PlaytimeForever: playtimeNotion, HasPlaytime: true,
		PlaytimeNotion: playtimeNotion, HasPlaytimeNotion: true,
		HltbMain: hltbMain, HltbCompletionist: hltbComp,
		CoverURL: coverPtr, CoverExpiryAt: coverRef.ExpiryAt,
		Genres: &genresJSON, NotionGenres: &genresJSON,
		Link: link, Platform: platform, Status: status, StartDate: startDate,
		CompletedAt: compDate, CompletionDate: compDate,
		Rating: rating, HasRating: true,
		UserNotes: userNotes, PersonalSummary: personalSummary, Summary: finalSummary,
		LastSyncAt: &editedAt, AuthoritativeReplace: true,
	})
	if err != nil {
		return err
	}
	if s.cache != nil && coverRef.Ephemeral && (coverNeedsRefresh || existing == nil || !eqOptStr(existing.CoverURL, coverPtr)) {
		s.downloadAndPersistCover(ctx, "games", saved.ID, page.ID, coverRef, now)
	}
	if existing != nil {
		stats.GamesUpdated++
	} else {
		stats.GamesCreated++
	}
	return nil
}
