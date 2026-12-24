package sync

import (
	"encoding/json"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

func isSameMinuteOrNear(notionEdit, localSync time.Time) bool {
	if localSync.IsZero() || notionEdit.IsZero() {
		return false
	}
	nMin := notionEdit.UTC().Unix() / 60
	lMin := localSync.UTC().Unix() / 60
	return nMin == lMin || (localSync.After(notionEdit) && localSync.Sub(notionEdit) < time.Minute)
}

func eqOptStr(existing, incoming *string) bool {
	if incoming == nil {
		return true
	}
	if existing == nil {
		return false
	}
	return *existing == *incoming
}

func eqOptFloat(existing, incoming *float64) bool {
	if incoming == nil {
		return true
	}
	if existing == nil {
		return false
	}
	return *existing == *incoming
}

func eqOptInt(existing, incoming *int) bool {
	if incoming == nil {
		return true
	}
	if existing == nil {
		return false
	}
	return *existing == *incoming
}

type gameIncoming struct {
	title, platform, status         string
	playtimeNotion                  float64
	steamAppID                      *int
	hltbMain, hltbComp, rating      *float64
	coverURL, link, startDate       *string
	completionDate, summary         *string
	genres                          []string
}

func hasGameDiff(ex *domain.Game, in gameIncoming) bool {
	if ex.Title != in.title || ex.Status != in.status || ex.Platform != in.platform {
		return true
	}
	if math.Round(ex.PlaytimeNotion*10) != math.Round(in.playtimeNotion*10) {
		return true
	}
	if !eqOptInt(ex.SteamAppID, in.steamAppID) ||
		!eqOptFloat(ex.HltbMain, in.hltbMain) ||
		!eqOptFloat(ex.HltbCompletionist, in.hltbComp) ||
		!eqOptFloat(ex.Rating, in.rating) ||
		!eqOptStr(ex.CoverURL, in.coverURL) ||
		!eqOptStr(ex.Link, in.link) ||
		!eqOptStr(ex.StartDate, in.startDate) ||
		!eqOptStr(ex.CompletionDate, in.completionDate) ||
		!eqOptStr(ex.Summary, in.summary) {
		return true
	}
	if len(in.genres) > 0 {
		b, _ := json.Marshal(in.genres)
		if ex.Genres != string(b) {
			return true
		}
	}
	return false
}

type movieIncoming struct {
	title, status                   string
	year                            *int
	rating                          *float64
	posterURL, overview, wikiURL    *string
	completionDate, summary         *string
	genres                          []string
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
	if len(in.genres) > 0 {
		b, _ := json.Marshal(in.genres)
		if ex.Genres != string(b) {
			return true
		}
	}
	return false
}
