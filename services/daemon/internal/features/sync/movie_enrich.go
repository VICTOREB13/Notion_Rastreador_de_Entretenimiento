package sync

import (
	"context"
	"encoding/json"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type MovieEnrichStats struct {
	MoviesProcessed int `json:"moviesProcessed"`
	MoviesEnriched  int `json:"moviesEnriched"`
	MoviesSkipped   int `json:"moviesSkipped"`
	DurationMs      int `json:"durationMs"`
}

// MovieMetadataService completa metadatos faltantes de películas en Notion respetando candados.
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
		rawTitle := extractTitle(page.Properties)
		if rawTitle == "" {
			stats.MoviesSkipped++
			continue
		}
		missCover := !hasCover(page)
		missLink := extractURL(page.Properties, "Link", "URL", "Wikipedia", "Enlace") == nil
		missOverview := extractRichText(page.Properties, "Resumen", "Sinopsis", "Overview", "Descripción", "Descripcion") == nil
		missGenre := !hasGenres(page.Properties)
		if !missCover && !missLink && !missOverview && !missGenre {
			stats.MoviesSkipped++
			continue
		}
		var tmdbData *ports.TmdbMovieMatch
		if (missCover || missOverview || missGenre) && s.tmdb != nil {
			tmdbData, _ = s.tmdb.SearchMovie(ctx, rawTitle, nil)
		}
		wikiURL := ""
		if missLink && s.wiki != nil {
			wikiURL, _ = s.wiki.SearchMovieWikiURL(ctx, rawTitle)
		}
		payload := make(map[string]any)
		var cover, icon map[string]any
		changed := false
		if missCover && tmdbData != nil && tmdbData.PosterPath != "" {
			payload[firstKey(page.Properties, "Portada", "Cover", "Imagen", "Poster", "Póster")] = map[string]any{
				"files": []map[string]any{{"type": "external", "name": "Poster", "external": map[string]any{"url": tmdbData.PosterPath}}},
			}
			cover = map[string]any{"type": "external", "external": map[string]any{"url": tmdbData.PosterPath}}
			icon = map[string]any{"type": "external", "external": map[string]any{"url": tmdbData.PosterPath}}
			changed = true
		}
		if missOverview && tmdbData != nil && tmdbData.Overview != "" {
			ov := tmdbData.Overview
			if len(ov) > 1900 {
				ov = ov[:1900]
			}
			payload[firstKey(page.Properties, "Resumen", "Sinopsis", "Overview", "Descripción", "Descripcion")] = map[string]any{
				"rich_text": []map[string]any{{"text": map[string]any{"content": ov}}},
			}
			changed = true
		}
		if missGenre && tmdbData != nil && len(tmdbData.Genres) > 0 {
			gKey := firstKey(page.Properties, "Géneros", "Género", "Generos", "Genero", "Genres", "Genre")
			gProp := findProp(page.Properties, "Géneros", "Género", "Generos", "Genero", "Genres", "Genre")
			if gProp != nil {
				if _, isSelect := gProp["select"]; isSelect {
					payload[gKey] = map[string]any{"select": map[string]any{"name": tmdbData.Genres[0]}}
				} else {
					payload[gKey] = map[string]any{"multi_select": multiSelect(tmdbData.Genres)}
				}
			} else {
				payload[gKey] = map[string]any{"multi_select": multiSelect(tmdbData.Genres)}
			}
			changed = true
		}
		if missLink && wikiURL != "" {
			payload[firstKey(page.Properties, "Link", "URL", "Wikipedia", "Enlace")] = map[string]any{"url": wikiURL}
			changed = true
		}
		if !changed {
			stats.MoviesSkipped++
			continue
		}
		if err := s.notion.UpdatePage(ctx, page.ID, payload, cover, icon); err != nil {
			return stats, err
		}
		stats.MoviesEnriched++
		baseTitle, parsedYear := domain.ExtractTitleAndYear(rawTitle)
		cleanTitle := domain.CleanGameTitle(baseTitle)
		existing, _ := s.movies.FindByNotionPageID(ctx, page.ID)
		if existing == nil && cleanTitle != "" {
			existing, _ = s.movies.FindByCleanTitle(ctx, cleanTitle)
		}
		status := "Por Ver"
		if existing != nil {
			status = ""
		}
		var tmdbID *int
		var posterPtr, ovPtr, wikiPtr, genresPtr *string
		if tmdbData != nil {
			id := tmdbData.ID
			tmdbID = &id
			if tmdbData.PosterPath != "" {
				p := tmdbData.PosterPath
				posterPtr = &p
			}
			if tmdbData.Overview != "" {
				o := tmdbData.Overview
				ovPtr = &o
			}
			b, _ := json.Marshal(tmdbData.Genres)
			gs := string(b)
			genresPtr = &gs
		}
		if wikiURL != "" {
			w := wikiURL
			wikiPtr = &w
		}
		_, _ = s.movies.Upsert(ctx, ports.MovieUpsert{
			NotionPageID: page.ID, Title: rawTitle, CleanTitle: cleanTitle,
			TmdbID: tmdbID, PosterURL: posterPtr, Overview: ovPtr, Genres: genresPtr, WikiURL: wikiPtr,
			Status: status, Year: parsedYear,
		})
	}
	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.MoviesEnriched > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{"type": "movies", "enriched": stats.MoviesEnriched})
	}
	return stats, nil
}
