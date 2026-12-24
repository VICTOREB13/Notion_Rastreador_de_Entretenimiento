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
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// RawgClient consulta portadas HD y géneros de videojuegos con caché en memoria.
type RawgClient struct {
	apiKey     string
	baseURL    string
	httpClient *http.Client
	mu         sync.RWMutex
	cache      map[string]*ports.RawgGameMatch
}

func NewRawgClient(apiKey string, httpClient *http.Client) *RawgClient {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 6 * time.Second}
	}
	return &RawgClient{
		apiKey:     apiKey,
		baseURL:    "https://api.rawg.io/api",
		httpClient: httpClient,
		cache:      make(map[string]*ports.RawgGameMatch),
	}
}

func (c *RawgClient) SearchGame(ctx context.Context, title string) (*ports.RawgGameMatch, error) {
	if c.apiKey == "" || strings.TrimSpace(title) == "" {
		return nil, nil
	}
	key := domain.CleanGameTitle(title)
	c.mu.RLock()
	if cached, ok := c.cache[key]; ok {
		c.mu.RUnlock()
		return cached, nil
	}
	c.mu.RUnlock()

	u := fmt.Sprintf("%s/games?key=%s&search=%s&page_size=1",
		c.baseURL, url.QueryEscape(c.apiKey), url.QueryEscape(title))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, nil
	}
	res, err := c.httpClient.Do(req)
	if err != nil {
		c.store(key, nil)
		return nil, nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		c.store(key, nil)
		return nil, nil
	}
	var payload struct {
		Results []struct {
			BackgroundImage string `json:"background_image"`
			Genres          []struct {
				Name string `json:"name"`
			} `json:"genres"`
		} `json:"results"`
	}
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil || len(payload.Results) == 0 {
		c.store(key, nil)
		return nil, nil
	}
	first := payload.Results[0]
	genres := make([]string, 0, len(first.Genres))
	for _, g := range first.Genres {
		if g.Name != "" {
			genres = append(genres, g.Name)
		}
	}
	match := &ports.RawgGameMatch{
		BackgroundImage: first.BackgroundImage,
		Genres:          genres,
	}
	c.store(key, match)
	return match, nil
}

func (c *RawgClient) store(key string, val *ports.RawgGameMatch) {
	c.mu.Lock()
	c.cache[key] = val
	c.mu.Unlock()
}
