package notion

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const maxBlockPages = 5

var supportedReviewBlockTypes = map[string]bool{
	"paragraph":          true,
	"quote":              true,
	"callout":            true,
	"bulleted_list_item": true,
	"numbered_list_item": true,
	"heading_1":          true,
	"heading_2":          true,
	"heading_3":          true,
}

type childDatabaseEntry struct {
	id    string
	title string
}

func (c *Client) resolvePageToDatabase(ctx context.Context, pageID, nameHint string) (string, error) {
	dbs := make([]childDatabaseEntry, 0)
	cursor := ""
	for page := 0; page < maxBlockPages; page++ {
		endpoint := c.baseURL + "/blocks/" + pageID + "/children?page_size=100"
		if cursor != "" {
			endpoint += "&start_cursor=" + url.QueryEscape(cursor)
		}
		res, err := c.doWithRetry(ctx, http.MethodGet, endpoint, nil)
		if err != nil {
			return "", err
		}
		body, rerr := io.ReadAll(res.Body)
		res.Body.Close()
		if rerr != nil {
			return "", rerr
		}
		if res.StatusCode < 200 || res.StatusCode >= 300 {
			return "", fmt.Errorf("notion resolvePageToDatabase error (%d): %s", res.StatusCode, string(body))
		}
		var blocks struct {
			Results []struct {
				ID            string `json:"id"`
				Type          string `json:"type"`
				ChildDatabase struct {
					Title string `json:"title"`
				} `json:"child_database"`
			} `json:"results"`
			HasMore    bool   `json:"has_more"`
			NextCursor string `json:"next_cursor"`
		}
		if err := json.Unmarshal(body, &blocks); err != nil {
			return "", err
		}
		for _, b := range blocks.Results {
			if b.Type == "child_database" && b.ID != "" {
				dbs = append(dbs, childDatabaseEntry{id: b.ID, title: strings.TrimSpace(b.ChildDatabase.Title)})
			}
		}
		if !blocks.HasMore || blocks.NextCursor == "" {
			break
		}
		cursor = blocks.NextCursor
	}
	if len(dbs) == 0 {
		return "", fmt.Errorf("la página %s no contiene ninguna child_database", pageID)
	}
	if len(dbs) == 1 {
		return dbs[0].id, nil
	}
	if hint := domain.CleanGameTitle(nameHint); hint != "" {
		matches := make([]childDatabaseEntry, 0)
		for _, db := range dbs {
			normTitle := domain.CleanGameTitle(db.title)
			if normTitle == hint || strings.Contains(normTitle, hint) || strings.Contains(hint, normTitle) {
				matches = append(matches, db)
			}
		}
		if len(matches) == 1 {
			return matches[0].id, nil
		}
	}
	names := make([]string, 0, len(dbs))
	for _, db := range dbs {
		label := db.title
		if label == "" {
			label = db.id
		} else {
			label = fmt.Sprintf("%s (%s)", db.title, db.id)
		}
		names = append(names, label)
	}
	return "", fmt.Errorf("la página %s contiene %d bases de datos hijas (%s); especifica el ID exacto de base de datos", pageID, len(dbs), strings.Join(names, ", "))
}

// FetchPageBlocks lee de forma paginada los bloques textuales del cuerpo de una página Notion.
func (c *Client) FetchPageBlocks(ctx context.Context, pageID string) ([]ports.NotionBlock, error) {
	if c.token == "" || pageID == "" || strings.HasPrefix(pageID, "steam-auto-") {
		return []ports.NotionBlock{}, nil
	}
	cleanID := domain.CleanNotionID(pageID)
	out := make([]ports.NotionBlock, 0)
	cursor := ""
	for page := 0; page < maxBlockPages; page++ {
		endpoint := c.baseURL + "/blocks/" + cleanID + "/children?page_size=100"
		if cursor != "" {
			endpoint += "&start_cursor=" + url.QueryEscape(cursor)
		}
		res, err := c.doWithRetry(ctx, http.MethodGet, endpoint, nil)
		if err != nil {
			return nil, err
		}
		body, rerr := io.ReadAll(res.Body)
		res.Body.Close()
		if rerr != nil {
			return nil, rerr
		}
		if res.StatusCode == http.StatusNotFound {
			return []ports.NotionBlock{}, nil
		}
		if res.StatusCode < 200 || res.StatusCode >= 300 {
			return nil, fmt.Errorf("notion fetchPageBlocks error (%d): %s", res.StatusCode, string(body))
		}
		var parsed struct {
			Results    []map[string]any `json:"results"`
			HasMore    bool             `json:"has_more"`
			NextCursor string           `json:"next_cursor"`
		}
		if err := json.Unmarshal(body, &parsed); err != nil {
			return nil, err
		}
		for _, b := range parsed.Results {
			bType, _ := b["type"].(string)
			if !supportedReviewBlockTypes[bType] {
				continue
			}
			bID, _ := b["id"].(string)
			text := extractBlockPlainText(b, bType)
			if text == "" {
				continue
			}
			out = append(out, ports.NotionBlock{ID: bID, Type: bType, Text: text})
		}
		if !parsed.HasMore || parsed.NextCursor == "" {
			break
		}
		cursor = parsed.NextCursor
	}
	return out, nil
}

func extractBlockPlainText(block map[string]any, blockType string) string {
	payload, ok := block[blockType].(map[string]any)
	if !ok {
		return ""
	}
	arr, ok := payload["rich_text"].([]any)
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

func (c *Client) GetPage(ctx context.Context, pageID string) (*ports.NotionPageDelta, error) {
	if c.token == "" || pageID == "" || strings.HasPrefix(pageID, "steam-auto-") {
		return nil, nil
	}
	res, err := c.doWithRetry(ctx, http.MethodGet, c.baseURL+"/pages/"+pageID, nil)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusNotFound {
		return nil, nil
	}
	bodyBytes, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, err
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("notion getPage error (%d): %s", res.StatusCode, string(bodyBytes))
	}
	var page notionPageResp
	if err := json.Unmarshal(bodyBytes, &page); err != nil {
		return nil, err
	}
	delta := page.toDelta()
	return &delta, nil
}

func (c *Client) CreatePage(ctx context.Context, databaseID string, properties map[string]any, cover, icon map[string]any) (*ports.NotionPageDelta, error) {
	if c.token == "" {
		return nil, fmt.Errorf("NOTION_TOKEN requerido para crear páginas")
	}
	payload := map[string]any{
		"parent":     map[string]any{"database_id": domain.CleanNotionID(databaseID)},
		"properties": properties,
	}
	if cover != nil {
		payload["cover"] = cover
	}
	if icon != nil {
		payload["icon"] = icon
	}
	res, err := c.doWithRetry(ctx, http.MethodPost, c.baseURL+"/pages", payload)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	bodyBytes, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, err
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("notion createPage error (%d): %s", res.StatusCode, string(bodyBytes))
	}
	var page notionPageResp
	if err := json.Unmarshal(bodyBytes, &page); err != nil {
		return nil, err
	}
	delta := page.toDelta()
	return &delta, nil
}

func (c *Client) UpdatePage(ctx context.Context, pageID string, properties map[string]any, cover, icon map[string]any) (*ports.NotionPageDelta, error) {
	if c.token == "" {
		return nil, fmt.Errorf("NOTION_TOKEN requerido para actualizar páginas")
	}
	payload := map[string]any{}
	if properties != nil {
		payload["properties"] = properties
	}
	if cover != nil {
		payload["cover"] = cover
	}
	if icon != nil {
		payload["icon"] = icon
	}
	res, err := c.doWithRetry(ctx, http.MethodPatch, c.baseURL+"/pages/"+pageID, payload)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	bodyBytes, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, err
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("notion updatePage error (%d): %s", res.StatusCode, string(bodyBytes))
	}
	var page notionPageResp
	if err := json.Unmarshal(bodyBytes, &page); err != nil {
		return nil, err
	}
	delta := page.toDelta()
	return &delta, nil
}
