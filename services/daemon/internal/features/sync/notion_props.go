package sync

import (
	"regexp"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

var (
	reNonAlphaNumKey = regexp.MustCompile(`[^a-z0-9]`)
	reFraction       = regexp.MustCompile(`(?i)(\d+(?:[.,]\d+)?)\s*(?:/|de|sobre)\s*(\d+(?:[.,]\d+)?)`)
)

func normalizePropKey(s string) string {
	return reNonAlphaNumKey.ReplaceAllString(domain.CleanGameTitle(s), "")
}

func findPropKey(props map[string]any, aliases ...string) string {
	for _, a := range aliases {
		if _, ok := props[a]; ok {
			return a
		}
	}
	lowerMap := make(map[string]string, len(props))
	normMap := make(map[string]string, len(props))
	for k := range props {
		lowerMap[strings.ToLower(k)] = k
		normMap[normalizePropKey(k)] = k
	}
	for _, a := range aliases {
		if k, ok := lowerMap[strings.ToLower(a)]; ok {
			return k
		}
	}
	for _, a := range aliases {
		if k, ok := normMap[normalizePropKey(a)]; ok {
			return k
		}
	}
	return ""
}

func findProp(props map[string]any, aliases ...string) map[string]any {
	k := findPropKey(props, aliases...)
	if k == "" {
		return nil
	}
	m, _ := props[k].(map[string]any)
	return m
}

func extractTitle(props map[string]any) string {
	prop := findProp(props, titleAliases...)
	if t := readRichSlice(prop, "title"); t != "" {
		return t
	}
	for _, raw := range props {
		if m, ok := raw.(map[string]any); ok && m["type"] == "title" {
			if t := readRichSlice(m, "title"); t != "" {
				return t
			}
		}
	}
	return ""
}

func readRichSlice(prop map[string]any, field string) string {
	if prop == nil {
		return ""
	}
	arr, ok := prop[field].([]any)
	if !ok {
		return ""
	}
	var b strings.Builder
	for _, item := range arr {
		m, ok := item.(map[string]any)
		if !ok {
			continue
		}
		if s, ok := m["plain_text"].(string); ok && s != "" {
			b.WriteString(s)
		} else if txt, ok := m["text"].(map[string]any); ok {
			if s, ok := txt["content"].(string); ok {
				b.WriteString(s)
			}
		}
	}
	return strings.TrimSpace(b.String())
}

func extractNumber(props map[string]any, aliases ...string) *float64 {
	prop := findProp(props, aliases...)
	if prop == nil {
		return nil
	}
	if n, ok := prop["number"].(float64); ok {
		return &n
	}
	if f, ok := prop["formula"].(map[string]any); ok && f["type"] == "number" {
		if n, ok := f["number"].(float64); ok {
			return &n
		}
	}
	return nil
}

func extractURL(props map[string]any, aliases ...string) *string {
	prop := findProp(props, aliases...)
	if prop == nil {
		return nil
	}
	if s, ok := prop["url"].(string); ok && strings.TrimSpace(s) != "" {
		v := strings.TrimSpace(s)
		return &v
	}
	if s := readRichSlice(prop, "rich_text"); s != "" {
		return &s
	}
	if f, ok := prop["formula"].(map[string]any); ok && f["type"] == "string" {
		if s, ok := f["string"].(string); ok && strings.TrimSpace(s) != "" {
			v := strings.TrimSpace(s)
			return &v
		}
	}
	return nil
}

func extractFileURL(props map[string]any, aliases ...string) *string {
	prop := findProp(props, aliases...)
	if prop == nil {
		return nil
	}
	if files, ok := prop["files"].([]any); ok && len(files) > 0 {
		if f0, ok := files[0].(map[string]any); ok {
			for _, key := range []string{"file", "external"} {
				if obj, ok := f0[key].(map[string]any); ok {
					if u, ok := obj["url"].(string); ok && strings.TrimSpace(u) != "" {
						v := strings.TrimSpace(u)
						return &v
					}
				}
			}
		}
	}
	if u, ok := prop["url"].(string); ok && strings.TrimSpace(u) != "" {
		v := strings.TrimSpace(u)
		return &v
	}
	return nil
}

func splitTextGenres(raw string) []string {
	parts := strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == ';' || r == '|'
	})
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func extractMultiSelectFromProp(prop map[string]any) []string {
	if prop == nil {
		return nil
	}
	if arr, ok := prop["multi_select"].([]any); ok {
		out := make([]string, 0, len(arr))
		for _, item := range arr {
			if m, ok := item.(map[string]any); ok {
				if name, ok := m["name"].(string); ok && strings.TrimSpace(name) != "" {
					out = append(out, strings.TrimSpace(name))
				}
			}
		}
		return out
	}
	if sel, ok := prop["select"].(map[string]any); ok {
		if name, ok := sel["name"].(string); ok && strings.TrimSpace(name) != "" {
			return []string{strings.TrimSpace(name)}
		}
	}
	if s := readRichSlice(prop, "rich_text"); s != "" {
		return splitTextGenres(s)
	}
	if roll, ok := prop["rollup"].(map[string]any); ok {
		if arr, ok := roll["array"].([]any); ok {
			out := make([]string, 0)
			for _, item := range arr {
				if m, ok := item.(map[string]any); ok {
					out = append(out, extractMultiSelectFromProp(m)...)
				}
			}
			return out
		}
	}
	return nil
}

func extractMultiSelect(props map[string]any, aliases ...string) []string {
	return extractMultiSelectFromProp(findProp(props, aliases...))
}

func extractSelect(props map[string]any, fallback string, aliases ...string) string {
	prop := findProp(props, aliases...)
	if prop != nil {
		for _, key := range []string{"status", "select"} {
			if sub, ok := prop[key].(map[string]any); ok {
				if name, ok := sub["name"].(string); ok && strings.TrimSpace(name) != "" {
					return strings.TrimSpace(name)
				}
			}
		}
	}
	return fallback
}

func extractRichText(props map[string]any, aliases ...string) *string {
	prop := findProp(props, aliases...)
	if prop == nil {
		return nil
	}
	if s := readRichSlice(prop, "rich_text"); s != "" {
		return &s
	}
	if f, ok := prop["formula"].(map[string]any); ok && f["type"] == "string" {
		if s, ok := f["string"].(string); ok && strings.TrimSpace(s) != "" {
			v := strings.TrimSpace(s)
			return &v
		}
	}
	return nil
}

func extractDate(props map[string]any, preferEnd bool, aliases ...string) *string {
	prop := findProp(props, aliases...)
	if prop == nil {
		return nil
	}
	if d, ok := prop["date"].(map[string]any); ok {
		if preferEnd {
			if s, ok := d["end"].(string); ok && s != "" {
				return &s
			}
		}
		if s, ok := d["start"].(string); ok && s != "" {
			return &s
		}
		if s, ok := d["end"].(string); ok && s != "" {
			return &s
		}
	}
	return nil
}

func formatBlocksText(blocks []ports.NotionBlock) *string {
	if len(blocks) == 0 {
		return nil
	}
	lines := make([]string, 0, len(blocks))
	for _, b := range blocks {
		if t := strings.TrimSpace(b.Text); t != "" {
			lines = append(lines, t)
		}
	}
	if len(lines) == 0 {
		return nil
	}
	joined := strings.Join(lines, "\n")
	return &joined
}
