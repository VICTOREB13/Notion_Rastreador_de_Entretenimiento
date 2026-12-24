package notion

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func (c *Client) resolvePageToDatabase(ctx context.Context, pageID string) string {
	res, err := c.doWithRetry(ctx, http.MethodGet, c.baseURL+"/blocks/"+pageID+"/children?page_size=100", nil)
	if err == nil {
		defer res.Body.Close()
		if res.StatusCode >= 200 && res.StatusCode < 300 {
			var blocks struct {
				Results []struct {
					ID   string `json:"id"`
					Type string `json:"type"`
				} `json:"results"`
			}
			if json.NewDecoder(res.Body).Decode(&blocks) == nil {
				for _, b := range blocks.Results {
					if b.Type == "child_database" && b.ID != "" {
						return b.ID
					}
				}
			}
		}
	}
	return ""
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

func (c *Client) CreatePage(ctx context.Context, databaseID string, properties map[string]any, cover, icon map[string]any) (string, error) {
	if c.token == "" {
		return "", fmt.Errorf("NOTION_TOKEN requerido para crear páginas")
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
		return "", err
	}
	defer res.Body.Close()
	bodyBytes, err := io.ReadAll(res.Body)
	if err != nil {
		return "", err
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return "", fmt.Errorf("notion createPage error (%d): %s", res.StatusCode, string(bodyBytes))
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(bodyBytes, &out); err != nil {
		return "", err
	}
	return out.ID, nil
}

func (c *Client) UpdatePage(ctx context.Context, pageID string, properties map[string]any, cover, icon map[string]any) error {
	if c.token == "" {
		return fmt.Errorf("NOTION_TOKEN requerido para actualizar páginas")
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
		return err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		b, _ := io.ReadAll(res.Body)
		return fmt.Errorf("notion updatePage error (%d): %s", res.StatusCode, string(b))
	}
	return nil
}
