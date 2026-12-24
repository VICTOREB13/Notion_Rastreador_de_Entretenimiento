package domain

import (
	"net/url"
	"strconv"
	"strings"
	"time"
)

// CoverAliases es la lista canónica SSoT de nombres de propiedad de portada en Notion.
var CoverAliases = []string{"Portada", "Cover", "Imagen", "Poster", "Póster", "Banner"}

// NotionCoverRef representa una URL de portada/icono extraída de Notion y su caducidad opcional.
type NotionCoverRef struct {
	URL       string
	ExpiryAt  *string
	Ephemeral bool
}

// ExtractSignedURLExpiry calcula la fecha RFC3339 de caducidad a partir de X-Amz-Date y X-Amz-Expires.
func ExtractSignedURLExpiry(raw string) *string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return nil
	}
	q := parsed.Query()
	amzDate := q.Get("X-Amz-Date")
	amzExpires := q.Get("X-Amz-Expires")
	if amzDate == "" || amzExpires == "" {
		return nil
	}
	start, err := time.Parse("20060102T150405Z", amzDate)
	if err != nil {
		return nil
	}
	secs, err := strconv.Atoi(amzExpires)
	if err != nil || secs <= 0 {
		return nil
	}
	exp := start.Add(time.Duration(secs) * time.Second).UTC().Format(time.RFC3339)
	return &exp
}

// IsEphemeralNotionURL detecta URLs S3 firmadas temporales de Notion o con X-Amz-Expires.
func IsEphemeralNotionURL(raw string) bool {
	if strings.TrimSpace(raw) == "" {
		return false
	}
	parsed, err := url.Parse(raw)
	if err != nil {
		return false
	}
	q := parsed.Query()
	if q.Get("X-Amz-Expires") != "" || q.Get("X-Amz-Signature") != "" {
		return true
	}
	host := strings.ToLower(parsed.Hostname())
	return strings.Contains(host, "prod-files-secure.s3.") ||
		strings.Contains(host, "secure.notion-static.com") ||
		(strings.Contains(host, "amazonaws.com") && q.Get("X-Amz-Credential") != "")
}

// IsExpirySoon indica si una fecha RFC3339 ya venció o vencerá en <= 1 minuto.
func IsExpirySoon(exp *string, now time.Time) bool {
	if exp == nil || strings.TrimSpace(*exp) == "" {
		return false
	}
	t, err := time.Parse(time.RFC3339, strings.TrimSpace(*exp))
	if err != nil {
		t, err = time.Parse(time.RFC3339Nano, strings.TrimSpace(*exp))
		if err != nil {
			return false
		}
	}
	return !now.UTC().Before(t.Add(-1 * time.Minute))
}

// ExtractNotionCover extrae la portada desde propiedades (`files` / `url`), `page.cover` o `page.icon`.
func ExtractNotionCover(props, cover, icon map[string]any) NotionCoverRef {
	if ref := extractPropCover(props); ref.URL != "" {
		return ref
	}
	if ref := extractVisualCover(cover); ref.URL != "" {
		return ref
	}
	return extractVisualCover(icon)
}

func extractPropCover(props map[string]any) NotionCoverRef {
	if props == nil {
		return NotionCoverRef{}
	}
	for _, alias := range CoverAliases {
		prop := lookupPropCI(props, alias)
		if prop == nil {
			continue
		}
		if files, ok := prop["files"].([]any); ok && len(files) > 0 {
			if f0, ok := files[0].(map[string]any); ok {
				if ref := extractVisualCover(f0); ref.URL != "" {
					return ref
				}
			}
		}
		if u, ok := prop["url"].(string); ok && strings.TrimSpace(u) != "" {
			clean := strings.TrimSpace(u)
			return NotionCoverRef{
				URL:       clean,
				ExpiryAt:  ExtractSignedURLExpiry(clean),
				Ephemeral: IsEphemeralNotionURL(clean),
			}
		}
	}
	return NotionCoverRef{}
}

func extractVisualCover(obj map[string]any) NotionCoverRef {
	if obj == nil {
		return NotionCoverRef{}
	}
	if fileObj, ok := obj["file"].(map[string]any); ok {
		if u, _ := fileObj["url"].(string); strings.TrimSpace(u) != "" {
			clean := strings.TrimSpace(u)
			var exp *string
			if rawExp, _ := fileObj["expiry_time"].(string); strings.TrimSpace(rawExp) != "" {
				e := strings.TrimSpace(rawExp)
				exp = &e
			}
			if exp == nil {
				exp = ExtractSignedURLExpiry(clean)
			}
			return NotionCoverRef{URL: clean, ExpiryAt: exp, Ephemeral: true}
		}
	}
	if extObj, ok := obj["external"].(map[string]any); ok {
		if u, _ := extObj["url"].(string); strings.TrimSpace(u) != "" {
			clean := strings.TrimSpace(u)
			return NotionCoverRef{
				URL:       clean,
				ExpiryAt:  ExtractSignedURLExpiry(clean),
				Ephemeral: IsEphemeralNotionURL(clean),
			}
		}
	}
	return NotionCoverRef{}
}

func lookupPropCI(props map[string]any, alias string) map[string]any {
	if raw, ok := props[alias].(map[string]any); ok {
		return raw
	}
	normAlias := strings.ToLower(CleanGameTitle(alias))
	for k, v := range props {
		if strings.ToLower(CleanGameTitle(k)) == normAlias {
			m, _ := v.(map[string]any)
			return m
		}
	}
	return nil
}

// ResolveDisplayCoverURL expone `/api/media/notion/{game|movie}/{id}` para portadas S3 efímeras o cacheadas localmente.
func ResolveDisplayCoverURL(entity, id string, rawURL, expiryAt, localPath *string) *string {
	if localPath != nil && strings.TrimSpace(*localPath) != "" && id != "" {
		u := "/api/media/notion/" + entity + "/" + id
		return &u
	}
	if rawURL == nil || strings.TrimSpace(*rawURL) == "" {
		return nil
	}
	if (expiryAt != nil && strings.TrimSpace(*expiryAt) != "") || IsEphemeralNotionURL(*rawURL) {
		if id != "" {
			u := "/api/media/notion/" + entity + "/" + id
			return &u
		}
	}
	cp := *rawURL
	return &cp
}
