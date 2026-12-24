package sync

import (
	"context"
	"log/slog"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func (s *NotionSyncService) SyncMovies(ctx context.Context, forceFullSync bool) (MovieSyncStats, error) {
	start := time.Now()
	stats := MovieSyncStats{}
	if s.moviesDBID == "" || s.notion == nil {
		return stats, nil
	}
	var pages []ports.NotionPageDelta
	var err error
	if !forceFullSync && !s.lastMovieSync.IsZero() {
		pages, err = s.notion.FetchModifiedPages(ctx, s.moviesDBID, s.lastMovieSync.Add(-watermarkLookback))
	} else {
		pages, err = s.notion.FetchAllPages(ctx, s.moviesDBID)
	}
	if err != nil {
		return stats, err
	}
	now := time.Now().UTC()
	for _, page := range pages {
		if err := s.syncSingleMoviePage(ctx, page, forceFullSync, now, &stats); err != nil {
			stats.Errors++
			slog.Warn("notion_sync_movie_page_error", "pageId", page.ID, "error", err)
		}
	}
	s.lastMovieSync = now
	stats.Processed = stats.MoviesProcessed
	stats.Updated = stats.MoviesUpdated
	stats.Created = stats.MoviesCreated
	stats.Deleted = stats.MoviesDeleted
	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.MoviesUpdated+stats.MoviesCreated+stats.MoviesDeleted > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{
			"entity": "movies", "updated": stats.MoviesUpdated, "created": stats.MoviesCreated, "deleted": stats.MoviesDeleted,
		})
	}
	return stats, nil
}

func (s *NotionSyncService) syncSingleMoviePage(ctx context.Context, page ports.NotionPageDelta, forceFullSync bool, now time.Time, stats *MovieSyncStats) error {
	if page.Archived {
		if existing, err := s.movies.FindByNotionPageID(ctx, page.ID); err != nil {
			return err
		} else if existing != nil {
			if err := s.movies.Delete(ctx, existing.ID); err != nil {
				return err
			}
			stats.MoviesDeleted++
		}
		return nil
	}
	rawTitle := extractTitle(page.Properties)
	if rawTitle == "" {
		return nil
	}
	stats.MoviesProcessed++
	title, detectedYear := domain.ExtractTitleAndYear(rawTitle)
	year := detectedYear
	if n := extractNumber(page.Properties, yearAliases...); n != nil {
		v := int(*n)
		year = &v
	}
	clean := domain.CleanMovieTitle(title, year)
	existing, err := s.movies.FindByNotionPageID(ctx, page.ID)
	if err != nil {
		return err
	}
	if existing == nil && clean != "" {
		if cand, err := s.movies.FindByCleanTitle(ctx, clean); err == nil && cand != nil && cand.NotionPageID == "" {
			existing = cand
		}
	}
	editedAt, err := time.Parse(time.RFC3339Nano, page.LastEditedTime)
	if err != nil {
		editedAt = now
	}
	editedChanged := existing == nil || existing.LastSyncAt == nil || editedAt.After(*existing.LastSyncAt)
	coverRef := domain.ExtractNotionCover(page.Properties, page.Cover, page.Icon)
	posterPtr := optStr(coverRef.URL)
	coverNeedsRefresh := s.cache != nil && existing != nil &&
		needsCoverRefresh(existing.PosterURL, existing.CoverExpiryAt, existing.CoverLocalPath, coverRef, now)

	if existing != nil && !forceFullSync && !editedChanged && !isWithin60s(editedAt, *existing.LastSyncAt) && !coverNeedsRefresh {
		return nil
	}

	overview := extractRichText(page.Properties, movieOverviewAliases...)
	genres := extractMultiSelect(page.Properties, genreAliases...)
	wiki := extractURL(page.Properties, linkAliases...)
	status := extractSelect(page.Properties, "Por Ver", statusAliases...)
	compDate := extractDate(page.Properties, true, movieDateAliases...)
	rating := extractRating(page.Properties, ratingAliases...)
	summary := extractSummary(page.Properties, reviewAliases...)

	blocksFetched := false
	if summary == nil && (existing == nil || editedChanged || forceFullSync) {
		blocks, berr := s.notion.FetchPageBlocks(ctx, page.ID)
		if berr != nil {
			stats.Errors++
			slog.Warn("notion_fetch_blocks_failed", "entity", "movies", "pageId", page.ID, "error", berr)
		} else {
			blocksFetched = true
			stats.BlocksRead += len(blocks)
			summary = formatBlocksText(blocks)
		}
	}
	finalSummary := summary
	if summary == nil && existing != nil && !blocksFetched {
		finalSummary = existing.Summary
	}

	incoming := movieIncoming{
		title: title, status: status, year: year, rating: rating, posterURL: posterPtr,
		overview: overview, wikiURL: wiki, completionDate: compDate, summary: finalSummary, genres: genres,
	}
	diff := existing == nil || hasMovieDiff(existing, incoming)
	if existing != nil && !diff && !coverNeedsRefresh {
		return nil
	}

	genresJSON := marshalGenres(genres)
	saved, err := s.movies.Upsert(ctx, ports.MovieUpsert{
		NotionPageID: page.ID, Title: title, CleanTitle: clean,
		PosterURL: posterPtr, CoverExpiryAt: coverRef.ExpiryAt,
		Overview: overview, Genres: &genresJSON, WikiURL: wiki,
		Status: status, Year: year, CompletionDate: compDate,
		Rating: rating, HasRating: true, Summary: finalSummary,
		LastSyncAt: &editedAt, AuthoritativeReplace: true,
	})
	if err != nil {
		return err
	}
	if s.cache != nil && coverRef.Ephemeral && (coverNeedsRefresh || existing == nil || !eqOptStr(existing.PosterURL, posterPtr)) {
		s.downloadAndPersistCover(ctx, "movies", saved.ID, page.ID, coverRef, now)
	}
	if existing != nil {
		stats.MoviesUpdated++
	} else {
		stats.MoviesCreated++
	}
	return nil
}
