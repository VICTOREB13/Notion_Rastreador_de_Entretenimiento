package notion

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const (
	defaultBaseURL = "https://api.notion.com/v1"
	notionVersion  = "2022-06-28"
)

// Client implementa ports.NotionClient usando net/http y reintentos ante 429/502/503/504.
type Client struct {
	token      string
	baseURL    string
	httpClient *http.Client
	sleep      func(context.Context, time.Duration) error
	mu         sync.RWMutex
	dbCache    map[string]string
	dbHints    map[string]string
}

func NewClient(token string, httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &Client{
		token:      domain.CleanNotionToken(token),
		baseURL:    defaultBaseURL,
		httpClient: httpClient,
		sleep:      sleepCtx,
		dbCache:    make(map[string]string),
		dbHints:    make(map[string]string),
	}
}

// WithDatabaseHint asocia un nombre esperado a un ID de página contenedor con múltiples child_database.
func (c *Client) WithDatabaseHint(id, hint string) *Client {
	clean := domain.CleanNotionID(id)
	if clean != "" && strings.TrimSpace(hint) != "" {
		c.mu.Lock()
		c.dbHints[clean] = strings.TrimSpace(hint)
		c.mu.Unlock()
	}
	return c
}

// WithBaseURL permite apuntar a httptest.Server en pruebas.
func (c *Client) WithBaseURL(baseURL string) *Client {
	c.baseURL = strings.TrimRight(baseURL, "/")
	return c
}

// WithSleep permite inyectar un sleep determinista en pruebas unitarias.
func (c *Client) WithSleep(fn func(context.Context, time.Duration) error) *Client {
	if fn != nil {
		c.sleep = fn
	}
	return c
}

func (c *Client) doWithRetry(ctx context.Context, method, fullURL string, body any) (*http.Response, error) {
	var rawBody []byte
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		rawBody = b
	}

	const maxRetries = 2
	var lastErr error
	for attempt := 0; attempt <= maxRetries; attempt++ {
		var reader io.Reader
		if rawBody != nil {
			reader = bytes.NewReader(rawBody)
		}
		req, err := http.NewRequestWithContext(ctx, method, fullURL, reader)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+c.token)
		req.Header.Set("Notion-Version", notionVersion)
		req.Header.Set("Content-Type", "application/json")

		res, err := c.httpClient.Do(req)
		if err != nil {
			lastErr = err
			if attempt < maxRetries && ctx.Err() == nil {
				if err := c.sleep(ctx, time.Duration(600*(attempt+1))*time.Millisecond); err != nil {
					return nil, err
				}
				continue
			}
			return nil, err
		}

		if shouldRetryStatus(res.StatusCode) && attempt < maxRetries {
			wait := time.Duration(600*(attempt+1)) * time.Millisecond
			if res.StatusCode == http.StatusTooManyRequests {
				if sec, err := strconv.Atoi(strings.TrimSpace(res.Header.Get("Retry-After"))); err == nil && sec > 0 && sec <= 10 {
					wait = time.Duration(sec) * time.Second
				} else {
					wait = time.Second
				}
			}
			_, _ = io.Copy(io.Discard, res.Body)
			res.Body.Close()
			if err := c.sleep(ctx, wait); err != nil {
				return nil, err
			}
			continue
		}
		return res, nil
	}
	return nil, lastErr
}

func shouldRetryStatus(code int) bool {
	return code == http.StatusTooManyRequests ||
		code == http.StatusBadGateway ||
		code == http.StatusServiceUnavailable ||
		code == http.StatusGatewayTimeout
}

func sleepCtx(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-t.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (c *Client) FetchModifiedPages(ctx context.Context, databaseID string, lastEditedAfter time.Time) ([]ports.NotionPageDelta, error) {
	filter := map[string]any{
		"timestamp": "last_edited_time",
		"last_edited_time": map[string]any{
			"after": lastEditedAfter.UTC().Format(time.RFC3339Nano),
		},
	}
	return c.queryDatabase(ctx, databaseID, filter, true)
}

func (c *Client) FetchAllPages(ctx context.Context, databaseID string) ([]ports.NotionPageDelta, error) {
	return c.queryDatabase(ctx, databaseID, nil, true)
}

type notionPageResp struct {
	ID             string         `json:"id"`
	LastEditedTime string         `json:"last_edited_time"`
	Properties     map[string]any `json:"properties"`
	Archived       bool           `json:"archived"`
	InTrash        bool           `json:"in_trash"`
	Cover          map[string]any `json:"cover"`
	Icon           map[string]any `json:"icon"`
}

func (p notionPageResp) toDelta() ports.NotionPageDelta {
	return ports.NotionPageDelta{
		ID:             p.ID,
		LastEditedTime: p.LastEditedTime,
		Properties:     p.Properties,
		Archived:       p.Archived || p.InTrash,
		Cover:          p.Cover,
		Icon:           p.Icon,
	}
}

func (c *Client) queryDatabase(ctx context.Context, databaseID string, filter map[string]any, retryResolve bool) ([]ports.NotionPageDelta, error) {
	rawClean := domain.CleanNotionID(databaseID)
	if c.token == "" || rawClean == "" {
		return []ports.NotionPageDelta{}, nil
	}
	c.mu.RLock()
	cleanID := c.dbCache[rawClean]
	c.mu.RUnlock()
	if cleanID == "" {
		cleanID = rawClean
	}

	endpoint := c.baseURL + "/databases/" + cleanID + "/query"
	results := make([]ports.NotionPageDelta, 0)
	cursor := ""

	for {
		payload := map[string]any{"page_size": 100}
		if filter != nil {
			payload["filter"] = filter
		}
		if cursor != "" {
			payload["start_cursor"] = cursor
		}
		res, err := c.doWithRetry(ctx, http.MethodPost, endpoint, payload)
		if err != nil {
			return nil, err
		}
		bodyBytes, err := io.ReadAll(res.Body)
		res.Body.Close()
		if err != nil {
			return nil, err
		}
		if res.StatusCode < 200 || res.StatusCode >= 300 {
			text := string(bodyBytes)
			if res.StatusCode == http.StatusBadRequest && strings.Contains(text, "is a page, not a database") && retryResolve {
				c.mu.RLock()
				hint := c.dbHints[rawClean]
				c.mu.RUnlock()
				resolved, rerr := c.resolvePageToDatabase(ctx, cleanID, hint)
				if rerr != nil {
					return nil, rerr
				}
				c.mu.Lock()
				c.dbCache[rawClean] = resolved
				c.dbCache[cleanID] = resolved
				c.mu.Unlock()
				return c.queryDatabase(ctx, resolved, filter, false)
			}
			return nil, fmt.Errorf("notion query error (%d): %s", res.StatusCode, text)
		}
		var parsed struct {
			Results    []notionPageResp `json:"results"`
			HasMore    bool             `json:"has_more"`
			NextCursor string           `json:"next_cursor"`
		}
		if err := json.Unmarshal(bodyBytes, &parsed); err != nil {
			return nil, err
		}
		for _, page := range parsed.Results {
			results = append(results, page.toDelta())
		}
		if !parsed.HasMore || parsed.NextCursor == "" {
			break
		}
		cursor = parsed.NextCursor
	}
	return results, nil
}
