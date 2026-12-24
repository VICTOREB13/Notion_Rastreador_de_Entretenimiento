package metadata

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

// WikipediaClient resuelve enlaces canónicos usando Wikipedia OpenSearch API.
type WikipediaClient struct {
	httpClient *http.Client
	mu         sync.RWMutex
	cache      map[string]string
}

func NewWikipediaClient(httpClient *http.Client) *WikipediaClient {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 4 * time.Second}
	}
	return &WikipediaClient{
		httpClient: httpClient,
		cache:      make(map[string]string),
	}
}

func (c *WikipediaClient) SearchArticleURL(ctx context.Context, query, language string) (string, error) {
	if language == "" {
		language = "es"
	}
	key := language + ":" + strings.ToLower(strings.TrimSpace(query))
	c.mu.RLock()
	if cached, ok := c.cache[key]; ok {
		c.mu.RUnlock()
		return cached, nil
	}
	c.mu.RUnlock()

	u := fmt.Sprintf("https://%s.wikipedia.org/w/api.php?action=opensearch&search=%s&limit=1&format=json",
		language, url.QueryEscape(query))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return "", nil
	}
	req.Header.Set("User-Agent", "NotionTracker/3.0 (contact: admin@local)")
	res, err := c.httpClient.Do(req)
	if err != nil {
		c.store(key, "")
		return "", nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		c.store(key, "")
		return "", nil
	}
	var payload []json.RawMessage
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil || len(payload) <= 3 {
		c.store(key, "")
		return "", nil
	}
	var urls []string
	if err := json.Unmarshal(payload[3], &urls); err != nil || len(urls) == 0 {
		c.store(key, "")
		return "", nil
	}
	c.store(key, urls[0])
	return urls[0], nil
}

func (c *WikipediaClient) SearchGameWikiURL(ctx context.Context, gameTitle string) (string, error) {
	clean := strings.TrimSpace(gameTitle)
	candidates := [][2]string{
		{"es", clean + " videojuego"},
		{"es", clean},
		{"en", clean + " video game"},
	}
	for _, cand := range candidates {
		if link, _ := c.SearchArticleURL(ctx, cand[1], cand[0]); link != "" {
			return link, nil
		}
	}
	return "", nil
}

func (c *WikipediaClient) SearchMovieWikiURL(ctx context.Context, movieTitle string) (string, error) {
	clean, _ := domain.ExtractTitleAndYear(movieTitle)
	candidates := [][2]string{
		{"es", clean + " (película)"},
		{"es", clean + " (film)"},
		{"es", clean},
		{"en", clean + " (film)"},
	}
	for _, cand := range candidates {
		if link, _ := c.SearchArticleURL(ctx, cand[1], cand[0]); link != "" {
			return link, nil
		}
	}
	return "", nil
}

func (c *WikipediaClient) store(key, val string) {
	c.mu.Lock()
	c.cache[key] = val
	c.mu.Unlock()
}
