package sync

import (
	"encoding/json"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

// isWithin60s implementa la frontera estricta: localSync - notionEdit < 60_000ms.
func isWithin60s(notionEdit, localSync time.Time) bool {
	if localSync.IsZero() || notionEdit.IsZero() {
		return false
	}
	diff := localSync.Sub(notionEdit)
	return diff >= 0 && diff < time.Minute
}

func eqOptStr(existing, incoming *string) bool {
	if existing == nil && incoming == nil {
		return true
	}
	if existing == nil || incoming == nil {
		return false
	}
	return *existing == *incoming
}

func eqOptFloat(existing, incoming *float64) bool {
	if existing == nil && incoming == nil {
		return true
	}
	if existing == nil || incoming == nil {
		return false
	}
	return *existing == *incoming
}

func eqOptInt(existing, incoming *int) bool {
	if existing == nil && incoming == nil {
		return true
	}
	if existing == nil || incoming == nil {
		return false
	}
	return *existing == *incoming
}

func marshalGenres(genres []string) string {
	if len(genres) == 0 {
		return "[]"
	}
	b, err := json.Marshal(genres)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func normalizeGenresJSON(raw string) string {
	if raw == "" {
		return "[]"
	}
	return raw
}

type gameIncoming struct {
	title, platform, status    string
	playtimeNotion             float64
	steamAppID                 *int
	hltbMain, hltbComp, rating *float64
	coverURL, link, startDate  *string
	completionDate             *string
	userNotes, personalSummary *string
	summary                    *string
	genres                     []string
}

func hasGameDiff(ex *domain.Game, in gameIncoming) bool {
	if ex.Title != in.title || ex.Status != in.status || ex.Platform != in.platform {
		return true
	}
	if math.Round(ex.PlaytimeNotion*10) != math.Round(in.playtimeNotion*10) ||
		math.Round(ex.PlaytimeForever*10) != math.Round(in.playtimeNotion*10) {
		return true
	}
	if !eqOptInt(ex.SteamAppID, in.steamAppID) ||
		!eqOptFloat(ex.HltbMain, in.hltbMain) ||
		!eqOptFloat(ex.HltbCompletionist, in.hltbComp) ||
		!eqOptFloat(ex.Rating, in.rating) ||
		!eqOptStr(ex.CoverURL, in.coverURL) ||
		!eqOptStr(ex.Link, in.link) ||
		!eqOptStr(ex.StartDate, in.startDate) ||
		!eqOptStr(ex.CompletedAt, in.completionDate) ||
		!eqOptStr(ex.CompletionDate, in.completionDate) ||
		!eqOptStr(ex.UserNotes, in.userNotes) ||
		!eqOptStr(ex.PersonalSummary, in.personalSummary) ||
		!eqOptStr(ex.Summary, in.summary) {
		return true
	}
	inGenres := marshalGenres(in.genres)
	return normalizeGenresJSON(ex.Genres) != inGenres || normalizeGenresJSON(ex.NotionGenres) != inGenres
}

type movieIncoming struct {
	title, status                string
	year                         *int
	rating                       *float64
	posterURL, overview, wikiURL *string
	completionDate, summary      *string
	genres                       []string
}

func hasMovieDiff(ex *domain.Movie, in movieIncoming) bool {
	if ex.Title != in.title || ex.Status != in.status {
		return true
	}
	if !eqOptInt(ex.Year, in.year) ||
		!eqOptFloat(ex.Rating, in.rating) ||
		!eqOptStr(ex.PosterURL, in.posterURL) ||
		!eqOptStr(ex.Overview, in.overview) ||
		!eqOptStr(ex.WikiURL, in.wikiURL) ||
		!eqOptStr(ex.CompletionDate, in.completionDate) ||
		!eqOptStr(ex.Summary, in.summary) {
		return true
	}
	return normalizeGenresJSON(ex.Genres) != marshalGenres(in.genres)
}
