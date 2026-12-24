package sync

import (
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type notionIndex struct {
	bySteam map[int]ports.NotionPageDelta
	byTitle map[string]ports.NotionPageDelta
	byID    map[string]ports.NotionPageDelta
	all     []struct {
		clean string
		page  ports.NotionPageDelta
	}
}

func indexNotionPages(pages []ports.NotionPageDelta) notionIndex {
	idx := notionIndex{
		bySteam: make(map[int]ports.NotionPageDelta),
		byTitle: make(map[string]ports.NotionPageDelta),
		byID:    make(map[string]ports.NotionPageDelta),
	}
	for _, p := range pages {
		if p.Archived {
			continue
		}
		idx.byID[p.ID] = p
		if sid := extractNumber(p.Properties, "Steam ID", "Steam App ID", "SteamId", "AppId"); sid != nil && *sid > 0 {
			idx.bySteam[int(*sid)] = p
		}
		if t := extractTitle(p.Properties); t != "" {
			clean := domain.CleanGameTitle(t)
			idx.byTitle[clean] = p
			idx.all = append(idx.all, struct {
				clean string
				page  ports.NotionPageDelta
			}{clean, p})
		}
	}
	return idx
}

func (idx notionIndex) match(appID int, clean, localPageID string) *ports.NotionPageDelta {
	if appID > 0 {
		if p, ok := idx.bySteam[appID]; ok {
			return &p
		}
	}
	if p, ok := idx.byTitle[clean]; ok {
		return &p
	}
	bestRatio := 0.9
	var matched *ports.NotionPageDelta
	for i := range idx.all {
		if r := domain.ComputeSimilarityRatio(clean, idx.all[i].clean); r >= bestRatio {
			bestRatio = r
			matched = &idx.all[i].page
		}
	}
	if matched == nil && localPageID != "" {
		if p, ok := idx.byID[localPageID]; ok {
			return &p
		}
	}
	return matched
}

func (idx *notionIndex) add(appID int, clean string, page ports.NotionPageDelta) {
	idx.byID[page.ID] = page
	if appID > 0 {
		idx.bySteam[appID] = page
	}
	if clean != "" {
		idx.byTitle[clean] = page
		idx.all = append(idx.all, struct {
			clean string
			page  ports.NotionPageDelta
		}{clean, page})
	}
}
