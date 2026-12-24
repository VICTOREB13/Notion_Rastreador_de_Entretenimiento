package sync

import (
	"strconv"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func extractRating(props map[string]any, aliases ...string) *float64 {
	prop := findProp(props, aliases...)
	if prop == nil {
		return nil
	}
	if n, ok := prop["number"].(float64); ok && n > 0 {
		return normalizeScore(n)
	}
	text := ""
	if sel, ok := prop["select"].(map[string]any); ok {
		text, _ = sel["name"].(string)
	} else if st, ok := prop["status"].(map[string]any); ok {
		text, _ = st["name"].(string)
	} else {
		text = readRichSlice(prop, "rich_text")
	}
	text = strings.TrimSpace(text)
	if text == "" {
		return nil
	}
	if m := reFraction.FindStringSubmatch(text); len(m) == 3 {
		v, err1 := strconv.ParseFloat(strings.ReplaceAll(m[1], ",", "."), 64)
		mx, err2 := strconv.ParseFloat(strings.ReplaceAll(m[2], ",", "."), 64)
		if err1 == nil && err2 == nil && v > 0 && mx > 0 {
			return normalizeScore((v / mx) * 5.0)
		}
	}
	stars := strings.Count(text, "⭐") + strings.Count(text, "★") + strings.Count(text, "🌟")
	if stars > 0 {
		v := float64(stars)
		if strings.Contains(text, "½") || strings.Contains(text, ".5") {
			v += 0.5
		}
		return normalizeScore(v)
	}
	if v, err := strconv.ParseFloat(strings.ReplaceAll(text, ",", "."), 64); err == nil && v > 0 {
		return normalizeScore(v)
	}
	return nil
}

func normalizeScore(n float64) *float64 {
	if n <= 0 || n > 100 {
		return nil
	}
	if n > 10 {
		n = n / 20.0
	} else if n > 5 {
		n = n / 2.0
	}
	if n < 0.5 {
		n = 0.5
	}
	if n > 5.0 {
		n = 5.0
	}
	v := float64(int(n*10+0.5)) / 10.0
	return &v
}

func extractSummary(props map[string]any, aliases ...string) *string {
	for _, a := range aliases {
		k := findPropKey(props, a)
		if k == "" {
			continue
		}
		lk := strings.ToLower(k)
		if strings.Contains(lk, "sinopsis") || strings.Contains(lk, "overview") || strings.Contains(lk, "plot") || strings.Contains(lk, "descrip") {
			continue
		}
		if v := extractRichText(props, k); v != nil {
			return v
		}
	}
	return nil
}

func hasCover(page ports.NotionPageDelta) bool {
	if extractPageCoverURL(page) != nil {
		return true
	}
	if extractFileURL(page.Properties, "Portada", "Cover", "Imagen", "Poster", "Póster") != nil {
		return true
	}
	return extractURL(page.Properties, "Portada", "Cover", "Imagen", "Poster", "Póster") != nil
}

func hasGenres(props map[string]any) bool {
	return len(extractMultiSelect(props, "Géneros", "Genero", "Género", "Genres", "Genre")) > 0
}
