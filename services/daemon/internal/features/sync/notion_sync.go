package sync

import (
	"context"
	"encoding/json"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const watermarkLookback = 2 * time.Minute

var (
	gameDateAliases  = []string{"Fecha de Culminación (primera campaña)", "Fecha de Culminación", "Fecha de Finalización", "Fecha de Término", "Fecha de Completado", "Completion Date", "Completed At", "Fecha Fin", "Culminado"}
	movieDateAliases = []string{"Fecha de Visualización", "Fecha de Culminación", "Fecha de Finalización", "Watched Date", "Fecha", "Completion Date", "Fecha Fin", "Vista en"}
	ratingAliases    = []string{"Calificación Personal", "Calificación", "Rating", "Puntuación", "Nota", "Score", "Estrellas"}
	summaryAliases   = []string{"Pensamiento Personal", "Pensamiento", "Opinión Personal", "Opinión", "Notas Personales", "Notas", "User Notes", "Personal Notes", "Mis Notas", "Mi Opinión", "Comentario Personal", "Review Personal", "Reseña Personal", "Reseña", "Personal Thoughts", "Personal Summary", "Crítica Personal"}
)

type GameSyncStats struct {
	Processed      int `json:"processed"`
	Updated        int `json:"updated"`
	Created        int `json:"created"`
	GamesProcessed int `json:"gamesProcessed"`
	GamesUpdated   int `json:"gamesUpdated"`
	GamesCreated   int `json:"gamesCreated"`
	DurationMs     int `json:"durationMs"`
}

type MovieSyncStats struct {
	Processed       int `json:"processed"`
	Updated         int `json:"updated"`
	Created         int `json:"created"`
	MoviesProcessed int `json:"moviesProcessed"`
	MoviesUpdated   int `json:"moviesUpdated"`
	MoviesCreated   int `json:"moviesCreated"`
	DurationMs      int `json:"durationMs"`
}

// NotionSyncService reconcilia Notion (SSoT) -> SQLite con lookback de 2 min y candados zero-overwrite.
type NotionSyncService struct {
	notion          ports.NotionClient
	games           ports.GameRepo
	movies          ports.MovieRepo
	broadcaster     ports.EventBroadcaster
	gamesDBID       string
	moviesDBID      string
	lastGameSync    time.Time
	lastMovieSync   time.Time
}

func NewNotionSyncService(notion ports.NotionClient, games ports.GameRepo, movies ports.MovieRepo, broadcaster ports.EventBroadcaster, gamesDBID, moviesDBID string) *NotionSyncService {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &NotionSyncService{notion: notion, games: games, movies: movies, broadcaster: broadcaster, gamesDBID: gamesDBID, moviesDBID: moviesDBID}
}

func (s *NotionSyncService) IsConfigured() bool {
	return s.notion != nil && (s.gamesDBID != "" || s.moviesDBID != "")
}

func (s *NotionSyncService) SyncGames(ctx context.Context, forceFullSync bool) (GameSyncStats, error) {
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
		if page.Archived {
			if existing, _ := s.games.FindByNotionPageID(ctx, page.ID); existing != nil {
				_ = s.games.Delete(ctx, existing.ID)
				stats.GamesUpdated++
			}
			continue
		}
		title := extractTitle(page.Properties)
		if title == "" {
			continue
		}
		stats.GamesProcessed++
		clean := domain.CleanGameTitle(title)
		var steamID *int
		if n := extractNumber(page.Properties, "Steam ID", "Steam ID ", "Steam App ID", "SteamId"); n != nil && *n > 0 {
			v := int(*n)
			steamID = &v
		}
		playtimeNotion := 0.0
		if n := extractNumber(page.Properties, "Horas Jugadas", "Horas", "Playtime"); n != nil {
			playtimeNotion = *n
		}
		hltbMain := extractNumber(page.Properties, "HLTB Principal", "HLTB Main")
		hltbComp := extractNumber(page.Properties, "HLTB Completista", "HLTB 100%")
		cover := domain.FirstNonNil(extractFileURL(page.Properties, "Portada", "Cover", "Banner"), extractPageCoverURL(page))
		genres := extractMultiSelect(page.Properties, "Géneros", "Generos", "Genres")
		link := extractURL(page.Properties, "Link", "URL", "Wikipedia", "Wiki", "Enlace")
		platform := extractSelect(page.Properties, "PC", "Plataforma", "Platform")
		status := extractSelect(page.Properties, "Por Jugar", "Estado", "Status")
		startDate := extractDate(page.Properties, false, "Fecha de Inicio", "Start Date")
		compDate := extractDate(page.Properties, true, gameDateAliases...)
		rating := extractRating(page.Properties, ratingAliases...)
		summary := extractSummary(page.Properties, summaryAliases...)

		existing, _ := s.games.FindByNotionPageID(ctx, page.ID)
		if existing == nil && clean != "" {
			existing, _ = s.games.FindByCleanTitle(ctx, clean)
		}
		editedAt, err := time.Parse(time.RFC3339Nano, page.LastEditedTime)
		if err != nil {
			editedAt = now
		}
		if existing != nil {
			if existing.Status == "Jugado" && status == "Por Jugar" {
				status = "Jugado"
			}
			if existing.LastSyncAt != nil && !editedAt.After(*existing.LastSyncAt) {
				if !isSameMinuteOrNear(editedAt, *existing.LastSyncAt) || !hasGameDiff(existing, gameIncoming{
					title: title, platform: platform, status: status, playtimeNotion: playtimeNotion,
					steamAppID: steamID, hltbMain: hltbMain, hltbComp: hltbComp, rating: rating,
					coverURL: cover, link: link, startDate: startDate, completionDate: compDate,
					summary: summary, genres: genres,
				}) {
					continue
				}
			}
		}
		playtimeForever := playtimeNotion
		if existing != nil {
			playtimeForever = math.Max(existing.PlaytimeForever, playtimeNotion)
		}
		var genresPtr *string
		if len(genres) > 0 {
			b, _ := json.Marshal(genres)
			s := string(b)
			genresPtr = &s
		}
		_, err = s.games.Upsert(ctx, ports.GameUpsert{
			NotionPageID: page.ID, Title: title, CleanTitle: clean, SteamAppID: steamID,
			PlaytimeForever: playtimeForever, HasPlaytime: true,
			PlaytimeNotion: playtimeNotion, HasPlaytimeNotion: true,
			HltbMain: hltbMain, HltbCompletionist: hltbComp,
			CoverURL: cover, Genres: genresPtr, NotionGenres: genresPtr,
			Link: link, Platform: platform, Status: status, StartDate: startDate,
			CompletedAt: compDate, CompletionDate: compDate,
			Rating: rating, HasRating: rating != nil,
			UserNotes: summary, PersonalSummary: summary, Summary: summary,
			LastSyncAt: &editedAt,
		})
		if err != nil {
			return stats, err
		}
		if existing != nil {
			stats.GamesUpdated++
		} else {
			stats.GamesCreated++
		}
	}
	s.lastGameSync = now
	stats.Processed = stats.GamesProcessed
	stats.Updated = stats.GamesUpdated
	stats.Created = stats.GamesCreated
	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.GamesUpdated > 0 || stats.GamesCreated > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{"entity": "games", "updated": stats.GamesUpdated, "created": stats.GamesCreated})
	}
	return stats, nil
}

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
		if page.Archived {
			if existing, _ := s.movies.FindByNotionPageID(ctx, page.ID); existing != nil {
				_ = s.movies.Delete(ctx, existing.ID)
				stats.MoviesUpdated++
			}
			continue
		}
		rawTitle := extractTitle(page.Properties)
		if rawTitle == "" {
			continue
		}
		stats.MoviesProcessed++
		title, detectedYear := domain.ExtractTitleAndYear(rawTitle)
		year := detectedYear
		if n := extractNumber(page.Properties, "Año", "Year"); n != nil {
			v := int(*n)
			year = &v
		}
		clean := domain.CleanGameTitle(title)
		poster := domain.FirstNonNil(extractFileURL(page.Properties, "Portada", "Poster", "Cover"), extractPageCoverURL(page))
		overview := extractRichText(page.Properties, "Resumen", "Overview", "Sinopsis")
		genres := extractMultiSelect(page.Properties, "Géneros", "Generos", "Genres")
		wiki := extractURL(page.Properties, "Link", "Wikipedia", "URL")
		status := extractSelect(page.Properties, "Por Ver", "Estado", "Status")
		compDate := extractDate(page.Properties, false, movieDateAliases...)
		rating := extractRating(page.Properties, ratingAliases...)
		summary := extractSummary(page.Properties, summaryAliases...)

		existing, _ := s.movies.FindByNotionPageID(ctx, page.ID)
		if existing == nil && clean != "" {
			existing, _ = s.movies.FindByCleanTitle(ctx, clean)
		}
		editedAt, err := time.Parse(time.RFC3339Nano, page.LastEditedTime)
		if err != nil {
			editedAt = now
		}
		if existing != nil {
			if existing.Status == "Vista" && status == "Por Ver" {
				status = "Vista"
			}
			if existing.LastSyncAt != nil && !editedAt.After(*existing.LastSyncAt) {
				if !isSameMinuteOrNear(editedAt, *existing.LastSyncAt) || !hasMovieDiff(existing, movieIncoming{
					title: title, status: status, year: year, rating: rating, posterURL: poster,
					overview: overview, wikiURL: wiki, completionDate: compDate, summary: summary, genres: genres,
				}) {
					continue
				}
			}
		}
		var genresPtr *string
		if len(genres) > 0 {
			b, _ := json.Marshal(genres)
			s := string(b)
			genresPtr = &s
		}
		_, err = s.movies.Upsert(ctx, ports.MovieUpsert{
			NotionPageID: page.ID, Title: title, CleanTitle: clean, PosterURL: poster,
			Overview: overview, Genres: genresPtr, WikiURL: wiki, Status: status, Year: year,
			CompletionDate: compDate, Rating: rating, HasRating: rating != nil, Summary: summary,
			LastSyncAt: &editedAt,
		})
		if err != nil {
			return stats, err
		}
		if existing != nil {
			stats.MoviesUpdated++
		} else {
			stats.MoviesCreated++
		}
	}
	s.lastMovieSync = now
	stats.Processed = stats.MoviesProcessed
	stats.Updated = stats.MoviesUpdated
	stats.Created = stats.MoviesCreated
	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.MoviesUpdated > 0 || stats.MoviesCreated > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{"entity": "movies", "updated": stats.MoviesUpdated, "created": stats.MoviesCreated})
	}
	return stats, nil
}
