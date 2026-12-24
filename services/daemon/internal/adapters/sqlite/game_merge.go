package sqlite

import (
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type gameUpdateState struct {
	pageID          string
	title           string
	platform        string
	status          string
	steamID         *int
	playtimeForever float64
	playtimeNotion  float64
	hltbMain        *float64
	hltbComp        *float64
	coverURL        *string
	coverExpiry     *string
	coverLocal      *string
	pending         bool
	genres          string
	notionGenres    string
	rating          *float64
	completedAt     *string
	completionDate  *string
	userNotes       *string
	personalSummary *string
	summary         *string
	link            *string
	startDate       *string
	lastSync        any
}

func resolveGameUpdate(existing *domain.Game, in ports.GameUpsert) gameUpdateState {
	completedAt := domain.FirstNonNil(in.CompletedAt, in.CompletionDate)
	completionDate := domain.FirstNonNil(in.CompletionDate, in.CompletedAt)
	userNotes := domain.FirstNonNil(in.UserNotes, in.PersonalSummary, in.Summary)
	personalSummary := domain.FirstNonNil(in.PersonalSummary, in.UserNotes, in.Summary)
	summary := domain.FirstNonNil(in.Summary, in.PersonalSummary, in.UserNotes)

	st := gameUpdateState{
		pageID:          existing.NotionPageID,
		title:           existing.Title,
		platform:        existing.Platform,
		status:          existing.Status,
		steamID:         existing.SteamAppID,
		playtimeForever: existing.PlaytimeForever,
		playtimeNotion:  existing.PlaytimeNotion,
		hltbMain:        existing.HltbMain,
		hltbComp:        existing.HltbCompletionist,
		coverURL:        existing.CoverURL,
		coverExpiry:     existing.CoverExpiryAt,
		coverLocal:      existing.CoverLocalPath,
		pending:         existing.PendingPush,
		genres:          existing.Genres,
		notionGenres:    existing.NotionGenres,
		rating:          existing.Rating,
		completedAt:     existing.CompletedAt,
		completionDate:  existing.CompletionDate,
		userNotes:       existing.UserNotes,
		personalSummary: existing.PersonalSummary,
		summary:         existing.Summary,
		link:            existing.Link,
		startDate:       existing.StartDate,
		lastSync:        toNullMillis(existing.LastSyncAt),
	}
	if in.NotionPageID != "" && (isRealNotionPageID(in.NotionPageID) || !isRealNotionPageID(existing.NotionPageID)) {
		st.pageID = in.NotionPageID
	}
	if in.Title != "" {
		st.title = in.Title
	}
	if in.Platform != "" {
		st.platform = in.Platform
	}
	if in.PendingPush != nil {
		st.pending = *in.PendingPush
	}
	if in.LastSyncAt != nil {
		st.lastSync = toNullMillis(in.LastSyncAt)
	}

	if in.AuthoritativeReplace {
		st.status = in.Status
		if st.status == "" {
			st.status = "Por Jugar"
		}
		if in.HasPlaytime {
			st.playtimeForever = in.PlaytimeForever
		}
		if in.HasPlaytimeNotion {
			st.playtimeNotion = in.PlaytimeNotion
		}
		st.steamID = in.SteamAppID
		st.hltbMain = in.HltbMain
		st.hltbComp = in.HltbCompletionist
		st.coverURL = in.CoverURL
		if in.CoverURL == nil || existing.CoverURL == nil || *in.CoverURL != *existing.CoverURL {
			st.coverExpiry = in.CoverExpiryAt
			st.coverLocal = in.CoverLocalPath
		} else {
			st.coverExpiry = domain.FirstNonNil(in.CoverExpiryAt, existing.CoverExpiryAt)
			st.coverLocal = domain.FirstNonNil(in.CoverLocalPath, existing.CoverLocalPath)
		}
		if in.PendingPush == nil {
			st.pending = false
		}
		st.genres = "[]"
		if in.Genres != nil && *in.Genres != "" {
			st.genres = *in.Genres
		}
		st.notionGenres = "[]"
		if in.NotionGenres != nil && *in.NotionGenres != "" {
			st.notionGenres = *in.NotionGenres
		} else if in.Genres != nil && *in.Genres != "" {
			st.notionGenres = *in.Genres
		}
		st.rating = in.Rating
		st.completedAt = completedAt
		st.completionDate = completionDate
		st.userNotes = userNotes
		st.personalSummary = personalSummary
		st.summary = summary
		st.link = in.Link
		st.startDate = in.StartDate
		return st
	}

	if in.HasPlaytime && in.PlaytimeForever > st.playtimeForever {
		st.playtimeForever = in.PlaytimeForever
	}
	if in.HasPlaytimeNotion {
		st.playtimeNotion = in.PlaytimeNotion
	}
	if in.Status != "" {
		if existing.Status == "Jugado" && in.Status == "Por Jugar" {
			st.status = "Jugado"
		} else {
			st.status = in.Status
		}
	}
	st.steamID = firstInt(in.SteamAppID, existing.SteamAppID)
	st.hltbMain = firstFloat(in.HltbMain, existing.HltbMain)
	st.hltbComp = firstFloat(in.HltbCompletionist, existing.HltbCompletionist)
	st.coverURL = domain.FirstNonNil(in.CoverURL, existing.CoverURL)
	st.coverExpiry = domain.FirstNonNil(in.CoverExpiryAt, existing.CoverExpiryAt)
	st.coverLocal = domain.FirstNonNil(in.CoverLocalPath, existing.CoverLocalPath)
	if in.HasRating {
		st.rating = in.Rating
	} else if st.rating == nil && in.Rating != nil {
		st.rating = in.Rating
	}
	if in.Genres != nil {
		st.genres = *in.Genres
	}
	if in.NotionGenres != nil {
		st.notionGenres = *in.NotionGenres
	}
	st.completedAt = domain.FirstNonNil(completedAt, existing.CompletedAt)
	st.completionDate = domain.FirstNonNil(completionDate, existing.CompletionDate)
	st.userNotes = domain.FirstNonNil(userNotes, existing.UserNotes)
	st.personalSummary = domain.FirstNonNil(personalSummary, existing.PersonalSummary)
	st.summary = domain.FirstNonNil(summary, existing.Summary)
	st.link = domain.FirstNonNil(in.Link, existing.Link)
	st.startDate = domain.FirstNonNil(in.StartDate, existing.StartDate)
	return st
}
