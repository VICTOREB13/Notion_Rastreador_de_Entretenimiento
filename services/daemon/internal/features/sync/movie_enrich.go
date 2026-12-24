package sync

import (
	"context"
	"log/slog"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type MovieEnrichStats struct {
	MoviesProcessed int `json:"moviesProcessed"`
	MoviesEnriched  int `json:"moviesEnriched"`
	MoviesSkipped   int `json:"moviesSkipped"`
	Errors          int `json:"errors"`
	DurationMs      int `json:"durationMs"`
}

// MovieMetadataService completa únicamente campos faltantes en Notion y reconcilia SQLite desde la respuesta confirmada.
type MovieMetadataService struct {
	notion      ports.NotionClient
	tmdb        ports.TmdbClient
	wiki        ports.WikipediaClient
	movies      ports.MovieRepo
	broadcaster ports.EventBroadcaster
	moviesDBID  string
}

func NewMovieMetadataService(notion ports.NotionClient, tmdb ports.TmdbClient, wiki ports.WikipediaClient, movies ports.MovieRepo, broadcaster ports.EventBroadcaster, moviesDBID string) *MovieMetadataService {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &MovieMetadataService{notion: notion, tmdb: tmdb, wiki: wiki, movies: movies, broadcaster: broadcaster, moviesDBID: moviesDBID}
}

func (s *MovieMetadataService) EnrichMovies(ctx context.Context) (MovieEnrichStats, error) {
	start := time.Now()
	stats := MovieEnrichStats{}
	if s.moviesDBID == "" || s.notion == nil {
		return stats, nil
	}
	pages, err := s.notion.FetchAllPages(ctx, s.moviesDBID)
	if err != nil {
		return stats, err
	}
	stats.MoviesProcessed = len(pages)
	for _, page := range pages {
		if page.Archived {
			continue
		}
		if err := s.enrichSingleMovie(ctx, page, &stats); err != nil {
			stats.Errors++
			slog.Warn("movie_enrich_page_error", "pageId", page.ID, "error", err)
		}
	}
	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.MoviesEnriched > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{"type": "movies", "enriched": stats.MoviesEnriched})
	}
	return stats, nil
}

func (s *MovieMetadataService) enrichSingleMovie(ctx context.Context, page ports.NotionPageDelta, stats *MovieEnrichStats) error {
	rawTitle := extractTitle(page.Properties)
	if rawTitle == "" {
		stats.MoviesSkipped++
		return nil
	}
	title, detectedYear := domain.ExtractTitleAndYear(rawTitle)
	year := detectedYear
	if n := extractNumber(page.Properties, yearAliases...); n != nil {
		v := int(*n)
		year = &v
	}

	missCover := !hasCover(page)
	missLink := extractURL(page.Properties, linkAliases...) == nil
	missOverview := extractRichText(page.Properties, movieOverviewAliases...) == nil
	missGenre := !hasGenres(page.Properties)
	if !missCover && !missLink && !missOverview && !missGenre {
		stats.MoviesSkipped++
		return nil
	}
	var tmdbData *ports.TmdbMovieMatch
	if (missCover || missOverview || missGenre) && s.tmdb != nil {
		tmdbData, _ = s.tmdb.SearchMovie(ctx, title, year)
	}
	wikiURL := ""
	if missLink && s.wiki != nil {
		wikiURL, _ = s.wiki.SearchMovieWikiURL(ctx, title)
	}
	payload := make(map[string]any)
	var cover, icon map[string]any
	if missCover && tmdbData != nil && tmdbData.PosterPath != "" {
		payload[firstKey(page.Properties, coverAliases...)] = map[string]any{
			"files": []map[string]any{{"type": "external", "name": "Poster", "external": map[string]any{"url": tmdbData.PosterPath}}},
		}
		cover = map[string]any{"type": "external", "external": map[string]any{"url": tmdbData.PosterPath}}
		icon = map[string]any{"type": "external", "external": map[string]any{"url": tmdbData.PosterPath}}
	}
	if missOverview && tmdbData != nil && tmdbData.Overview != "" {
		ov := truncateRunes(tmdbData.Overview, 1900)
		payload[firstKey(page.Properties, movieOverviewAliases...)] = map[string]any{
			"rich_text": []map[string]any{{"text": map[string]any{"content": ov}}},
		}
	}
	if missGenre && tmdbData != nil && len(tmdbData.Genres) > 0 {
		gKey := firstKey(page.Properties, genreAliases...)
		gProp := findProp(page.Properties, genreAliases...)
		if gProp != nil {
			if _, isSelect := gProp["select"]; isSelect {
				payload[gKey] = map[string]any{"select": map[string]any{"name": tmdbData.Genres[0]}}
			} else {
				payload[gKey] = map[string]any{"multi_select": multiSelect(tmdbData.Genres)}
			}
		} else {
			payload[gKey] = map[string]any{"multi_select": multiSelect(tmdbData.Genres)}
		}
	}
	if missLink && wikiURL != "" {
		payload[firstKey(page.Properties, linkAliases...)] = map[string]any{"url": wikiURL}
	}
	if len(payload) == 0 {
		stats.MoviesSkipped++
		return nil
	}
	updatedPage, err := s.notion.UpdatePage(ctx, page.ID, payload, cover, icon)
	if err != nil {
		return err
	}
	stats.MoviesEnriched++

	// Reconciliar SQLite únicamente con la respuesta confirmada de Notion (sin corromper estado/géneros/título).
	confirmed := page
	if updatedPage != nil {
		if len(updatedPage.Properties) > 0 {
			confirmed.Properties = updatedPage.Properties
		}
		if updatedPage.Cover != nil {
			confirmed.Cover = updatedPage.Cover
		}
		if updatedPage.Icon != nil {
			confirmed.Icon = updatedPage.Icon
		}
		if updatedPage.LastEditedTime != "" {
			confirmed.LastEditedTime = updatedPage.LastEditedTime
		}
	}
	var lastSync *time.Time
	if t, perr := time.Parse(time.RFC3339Nano, confirmed.LastEditedTime); perr == nil {
		lastSync = &t
	}
	cRawTitle := extractTitle(confirmed.Properties)
	if cRawTitle == "" {
		cRawTitle = rawTitle
	}
	cTitle, cYear := domain.ExtractTitleAndYear(cRawTitle)
	if n := extractNumber(confirmed.Properties, yearAliases...); n != nil {
		v := int(*n)
		cYear = &v
	}
	existing, _ := s.movies.FindByNotionPageID(ctx, page.ID)
	effectiveYear := cYear
	if effectiveYear == nil && existing != nil {
		effectiveYear = existing.Year
	}
	cleanTitle := domain.CleanMovieTitle(cTitle, effectiveYear)
	var tmdbID *int
	if tmdbData != nil && tmdbData.ID > 0 {
		id := tmdbData.ID
		tmdbID = &id
	}
	var posterPtr, ovPtr, wikiPtr, genresPtr *string
	if coverRef := domain.ExtractNotionCover(confirmed.Properties, confirmed.Cover, confirmed.Icon); coverRef.URL != "" {
		posterPtr = optStr(coverRef.URL)
	}
	if ov := extractRichText(confirmed.Properties, movieOverviewAliases...); ov != nil {
		ovPtr = ov
	}
	if w := extractURL(confirmed.Properties, linkAliases...); w != nil {
		wikiPtr = w
	}
	if g := extractMultiSelect(confirmed.Properties, genreAliases...); len(g) > 0 {
		gs := marshalGenres(g)
		genresPtr = &gs
	}
	status := extractSelect(confirmed.Properties, "", statusAliases...)
	var saveTitle string
	if existing == nil {
		saveTitle = cTitle
		if status == "" {
			status = "Por Ver"
		}
	}
	_, err = s.movies.Upsert(ctx, ports.MovieUpsert{
		NotionPageID: page.ID, Title: saveTitle, CleanTitle: cleanTitle,
		TmdbID: tmdbID, PosterURL: posterPtr, Overview: ovPtr, Genres: genresPtr, WikiURL: wikiPtr,
		Status: status, Year: effectiveYear, LastSyncAt: lastSync,
	})
	return err
}

func truncateRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}
