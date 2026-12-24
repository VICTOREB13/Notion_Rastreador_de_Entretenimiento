package domain

import "encoding/json"

// ParseStringSlice decodifica un array JSON de strings sin devolver nil.
func ParseStringSlice(raw string) []string {
	if raw == "" {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal([]byte(raw), &out); err != nil || out == nil {
		return []string{}
	}
	return out
}

// FirstNonNil devuelve el primer puntero string no nulo y no vacío.
func FirstNonNil(values ...*string) *string {
	for _, v := range values {
		if v != nil && *v != "" {
			cp := *v
			return &cp
		}
	}
	return nil
}

// ToDTO transforma un Game de persistencia a GameDTO compatible con apps/web.
func (g Game) ToDTO(enrichment *AiEnrichmentResult) GameDTO {
	genres := ParseStringSlice(g.Genres)
	notionGenres := ParseStringSlice(g.NotionGenres)
	if len(notionGenres) == 0 {
		notionGenres = genres
	}
	completed := FirstNonNil(g.CompletedAt, g.CompletionDate)
	completion := FirstNonNil(g.CompletionDate, g.CompletedAt)
	notes := FirstNonNil(g.UserNotes, g.PersonalSummary, g.Summary)
	personal := FirstNonNil(g.PersonalSummary, g.UserNotes, g.Summary)
	summary := FirstNonNil(g.Summary, g.PersonalSummary, g.UserNotes)
	return GameDTO{
		ID:                g.ID,
		NotionPageID:      g.NotionPageID,
		Title:             g.Title,
		CleanTitle:        g.CleanTitle,
		SteamAppID:        g.SteamAppID,
		PlaytimeForever:   g.PlaytimeForever,
		PlaytimeNotion:    g.PlaytimeNotion,
		HltbMain:          g.HltbMain,
		HltbCompletionist: g.HltbCompletionist,
		CoverURL:          ResolveDisplayCoverURL("game", g.ID, g.CoverURL, g.CoverExpiryAt, g.CoverLocalPath),
		CoverExpiryAt:     g.CoverExpiryAt,
		CoverLocalPath:    g.CoverLocalPath,
		Genres:            genres,
		NotionGenres:      notionGenres,
		Rating:            g.Rating,
		CompletedAt:       completed,
		CompletionDate:    completion,
		UserNotes:         notes,
		PersonalSummary:   personal,
		Summary:           summary,
		Link:              g.Link,
		Platform:          g.Platform,
		Status:            g.Status,
		StartDate:         g.StartDate,
		LastSyncAt:        g.LastSyncAt,
		CreatedAt:         g.CreatedAt,
		UpdatedAt:         g.UpdatedAt,
		AiEnrichment:      enrichment,
	}
}

// ToDTO transforma un Movie de persistencia a MovieDTO compatible con apps/web.
func (m Movie) ToDTO(enrichment *AiEnrichmentResult) MovieDTO {
	return MovieDTO{
		ID:             m.ID,
		NotionPageID:   m.NotionPageID,
		Title:          m.Title,
		CleanTitle:     m.CleanTitle,
		TmdbID:         m.TmdbID,
		PosterURL:      ResolveDisplayCoverURL("movie", m.ID, m.PosterURL, m.CoverExpiryAt, m.CoverLocalPath),
		CoverExpiryAt:  m.CoverExpiryAt,
		CoverLocalPath: m.CoverLocalPath,
		Overview:       m.Overview,
		Genres:         ParseStringSlice(m.Genres),
		WikiURL:        m.WikiURL,
		Status:         m.Status,
		Year:           m.Year,
		CompletionDate: m.CompletionDate,
		Rating:         m.Rating,
		Summary:        m.Summary,
		LastSyncAt:     m.LastSyncAt,
		CreatedAt:      m.CreatedAt,
		UpdatedAt:      m.UpdatedAt,
		AiEnrichment:   enrichment,
	}
}
