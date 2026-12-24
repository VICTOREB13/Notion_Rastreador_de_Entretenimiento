package metadata

import (
	"bytes"
	"context"
	"encoding/json"
	"math"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// HltbClient estima horas de historia principal y completista en HowLongToBeat.
type HltbClient struct {
	endpoint   string
	httpClient *http.Client
	mu         sync.RWMutex
	cache      map[string]ports.HltbEstimate
}

func NewHltbClient(httpClient *http.Client) *HltbClient {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 8 * time.Second}
	}
	return &HltbClient{
		endpoint:   "https://howlongtobeat.com/api/search",
		httpClient: httpClient,
		cache:      make(map[string]ports.HltbEstimate),
	}
}

func (c *HltbClient) SearchDuration(ctx context.Context, title string) (ports.HltbEstimate, error) {
	if strings.TrimSpace(title) == "" {
		return ports.HltbEstimate{}, nil
	}
	clean := domain.CleanGameTitle(title)
	c.mu.RLock()
	if cached, ok := c.cache[clean]; ok {
		c.mu.RUnlock()
		return cached, nil
	}
	c.mu.RUnlock()

	payload := map[string]any{
		"searchType":  "games",
		"searchTerms": strings.Fields(clean),
		"searchPage":  1,
		"size":        5,
		"useCache":    true,
		"searchOptions": map[string]any{
			"games": map[string]any{
				"userId": 0, "platform": "", "sortCategory": "popular",
				"rangeCategory": "main", "rangeTime": map[string]any{"min": nil, "max": nil},
				"gameplay": map[string]any{"perspective": "", "flow": "", "genre": "", "difficulty": ""},
				"rangeYear": map[string]any{"min": "", "max": ""}, "modifier": "",
			},
			"users": map[string]any{"sortCategory": "postcount"},
			"lists": map[string]any{"sortCategory": "follows"},
			"filter": "", "sort": 0, "randomizer": 0,
		},
	}
	raw, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(raw))
	if err != nil {
		return ports.HltbEstimate{}, nil
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36")
	req.Header.Set("Referer", "https://howlongtobeat.com")
	req.Header.Set("Origin", "https://howlongtobeat.com")

	res, err := c.httpClient.Do(req)
	if err != nil {
		c.store(clean, ports.HltbEstimate{})
		return ports.HltbEstimate{}, nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		c.store(clean, ports.HltbEstimate{})
		return ports.HltbEstimate{}, nil
	}
	var resp struct {
		Data []struct {
			CompMain float64 `json:"comp_main"`
			Comp100  float64 `json:"comp_100"`
		} `json:"data"`
	}
	if err := json.NewDecoder(res.Body).Decode(&resp); err != nil || len(resp.Data) == 0 {
		c.store(clean, ports.HltbEstimate{})
		return ports.HltbEstimate{}, nil
	}
	var est ports.HltbEstimate
	if resp.Data[0].CompMain > 0 {
		h := math.Round((resp.Data[0].CompMain/3600.0)*10) / 10
		est.MainHours = &h
	}
	if resp.Data[0].Comp100 > 0 {
		h := math.Round((resp.Data[0].Comp100/3600.0)*10) / 10
		est.CompletionistHours = &h
	}
	c.store(clean, est)
	return est, nil
}

func (c *HltbClient) store(key string, val ports.HltbEstimate) {
	c.mu.Lock()
	c.cache[key] = val
	c.mu.Unlock()
}
