package sync

import (
	"slices"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

var romanTokens = map[string]bool{
	"i": true, "ii": true, "iii": true, "iv": true, "v": true,
	"vi": true, "vii": true, "viii": true, "ix": true, "x": true,
	"xi": true, "xii": true, "xiii": true, "xiv": true, "xv": true,
	"xvi": true, "xvii": true, "xviii": true, "xix": true, "xx": true,
}

func isNumericToken(tok string) bool {
	if tok == "" {
		return false
	}
	for i := 0; i < len(tok); i++ {
		if tok[i] < '0' || tok[i] > '9' {
			return false
		}
	}
	return true
}

func extractSequenceTokens(clean string) []string {
	fields := strings.Fields(clean)
	out := make([]string, 0)
	for _, f := range fields {
		if isNumericToken(f) || romanTokens[f] {
			out = append(out, f)
		}
	}
	return out
}

type notionIndex struct {
	bySteam map[int]ports.NotionPageDelta
	byTitle map[string]ports.NotionPageDelta
	byID    map[string]ports.NotionPageDelta
	all     []struct {
		clean  string
		seqTok []string
		page   ports.NotionPageDelta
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
		if sid := extractNumber(p.Properties, steamIDAliases...); sid != nil && *sid > 0 {
			idx.bySteam[int(*sid)] = p
		}
		if t := extractTitle(p.Properties); t != "" {
			clean := domain.CleanGameTitle(t)
			idx.byTitle[clean] = p
			idx.all = append(idx.all, struct {
				clean  string
				seqTok []string
				page   ports.NotionPageDelta
			}{clean, extractSequenceTokens(clean), p})
		}
	}
	return idx
}

func steamIDCompatible(appID int, p ports.NotionPageDelta) bool {
	if appID <= 0 {
		return true
	}
	sid := extractNumber(p.Properties, steamIDAliases...)
	return sid == nil || int(*sid) <= 0 || int(*sid) == appID
}

func (idx notionIndex) match(appID int, clean, localPageID string) *ports.NotionPageDelta {
	if appID > 0 {
		if p, ok := idx.bySteam[appID]; ok {
			return &p
		}
	}
	if p, ok := idx.byTitle[clean]; ok && steamIDCompatible(appID, p) {
		return &p
	}
	wantSeq := extractSequenceTokens(clean)
	bestRatio := 0.0
	var matched *ports.NotionPageDelta
	for i := range idx.all {
		if !steamIDCompatible(appID, idx.all[i].page) {
			continue
		}
		if !slices.Equal(wantSeq, idx.all[i].seqTok) {
			continue
		}
		if r := domain.ComputeSimilarityRatio(clean, idx.all[i].clean); r >= 0.9 && r > bestRatio {
			bestRatio = r
			matched = &idx.all[i].page
		}
	}
	if matched == nil && localPageID != "" && !strings.HasPrefix(localPageID, "steam-auto-") {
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
			clean  string
			seqTok []string
			page   ports.NotionPageDelta
		}{clean, extractSequenceTokens(clean), page})
	}
}
