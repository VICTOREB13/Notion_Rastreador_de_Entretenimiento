package metadata

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

var tmdbGenreMap = map[int]string{
	28: "Acción", 12: "Aventura", 16: "Animación", 35: "Comedia", 80: "Crimen",
	99: "Documental", 18: "Drama", 10751: "Familia", 14: "Fantasía", 36: "Historia",
	27: "Terror", 10402: "Música", 9648: "Misterio", 10749: "Romance", 878: "Ciencia ficción",
	10770: "Película de TV", 53: "Suspense", 10752: "Bélica", 37: "Western",
}

// TmdbClient consulta películas en español con fallback a en-US.
type TmdbClient struct {
	apiKey       string
	baseURL      string
	imageBaseURL string
	httpClient   *http.Client
	mu           sync.RWMutex
	cache        map[string]*ports.TmdbMovieMatch
}

func NewTmdbClient(apiKey string, httpClient *http.Client) *TmdbClient {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 8 * time.Second}
	}
	return &TmdbClient{
		apiKey:       apiKey,
		baseURL:      "https://api.themoviedb.org/3",
		imageBaseURL: "https://image.tmdb.org/t/p/w500",
		httpClient:   httpClient,
		cache:        make(map[string]*ports.TmdbMovieMatch),
	}
}

func (c *TmdbClient) SearchMovie(ctx context.Context, rawTitle string, yearFilter *int) (*ports.TmdbMovieMatch, error) {
	if c.apiKey == "" || strings.TrimSpace(rawTitle) == "" {
		return nil, nil
	}
	cleanTitle, parsedYear := domain.ExtractTitleAndYear(rawTitle)
	targetYear := yearFilter
	if targetYear == nil {
		targetYear = parsedYear
	}
	yearKey := "any"
	if targetYear != nil {
		yearKey = strconv.Itoa(*targetYear)
	}
	cacheKey := strings.ToLower(cleanTitle) + "_" + yearKey
	c.mu.RLock()
	if cached, ok := c.cache[cacheKey]; ok {
		c.mu.RUnlock()
		return cached, nil
	}
	c.mu.RUnlock()

	type strategy struct {
		query    string
		year     *int
		language string
	}
	strategies := make([]strategy, 0, 4)
	if targetYear != nil {
		strategies = append(strategies, strategy{cleanTitle, targetYear, "es-ES"})
	}
	strategies = append(strategies, strategy{cleanTitle, nil, "es-ES"}, strategy{cleanTitle, nil, "en-US"})
	if cleanTitle != strings.TrimSpace(rawTitle) {
		strategies = append(strategies, strategy{strings.TrimSpace(rawTitle), nil, "es-ES"})
	}

	type tmdbItem struct {
		ID            int    `json:"id"`
		Title         string `json:"title"`
		OriginalTitle string `json:"original_title"`
		Overview      string `json:"overview"`
		PosterPath    string `json:"poster_path"`
		ReleaseDate   string `json:"release_date"`
		GenreIDs      []int  `json:"genre_ids"`
	}
	var best *tmdbItem
	for _, st := range strategies {
		q := url.Values{}
		q.Set("api_key", c.apiKey)
		q.Set("query", st.query)
		q.Set("language", st.language)
		if st.year != nil {
			q.Set("year", strconv.Itoa(*st.year))
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+"/search/movie?"+q.Encode(), nil)
		if err != nil {
			continue
		}
		res, err := c.httpClient.Do(req)
		if err != nil {
			continue
		}
		var data struct {
			Results []tmdbItem `json:"results"`
		}
		if res.StatusCode >= 200 && res.StatusCode < 300 {
			_ = json.NewDecoder(res.Body).Decode(&data)
		}
		res.Body.Close()
		if len(data.Results) > 0 {
			best = &data.Results[0]
			break
		}
	}
	if best == nil {
		c.store(cacheKey, nil)
		return nil, nil
	}

	overview := best.Overview
	if overview == "" {
		if en, _ := c.GetMovieDetails(ctx, best.ID, "en-US"); en != nil {
			overview = en.Overview
		}
	}
	genres := make([]string, 0, len(best.GenreIDs))
	for _, id := range best.GenreIDs {
		if name := tmdbGenreMap[id]; name != "" {
			genres = append(genres, name)
		}
	}
	if len(genres) == 0 {
		genres = []string{"Otro"}
	}
	poster := ""
	if best.PosterPath != "" {
		poster = c.imageBaseURL + best.PosterPath
	}
	title := best.Title
	if title == "" {
		title = cleanTitle
	}
	orig := best.OriginalTitle
	if orig == "" {
		orig = cleanTitle
	}
	match := &ports.TmdbMovieMatch{
		ID:            best.ID,
		Title:         title,
		OriginalTitle: orig,
		Overview:      overview,
		PosterPath:    poster,
		ReleaseDate:   best.ReleaseDate,
		Genres:        genres,
	}
	c.store(cacheKey, match)
	return match, nil
}

func (c *TmdbClient) GetMovieDetails(ctx context.Context, tmdbID int, language string) (*ports.TmdbMovieMatch, error) {
	if c.apiKey == "" || tmdbID <= 0 {
		return nil, nil
	}
	if language == "" {
		language = "es-ES"
	}
	u := fmt.Sprintf("%s/movie/%d?api_key=%s&language=%s",
		c.baseURL, tmdbID, url.QueryEscape(c.apiKey), url.QueryEscape(language))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, nil
	}
	res, err := c.httpClient.Do(req)
	if err != nil {
		return nil, nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, nil
	}
	var data struct {
		ID            int    `json:"id"`
		Title         string `json:"title"`
		OriginalTitle string `json:"original_title"`
		Overview      string `json:"overview"`
		PosterPath    string `json:"poster_path"`
		ReleaseDate   string `json:"release_date"`
		Genres        []struct {
			Name string `json:"name"`
		} `json:"genres"`
	}
	if err := json.NewDecoder(res.Body).Decode(&data); err != nil {
		return nil, nil
	}
	genres := make([]string, 0, len(data.Genres))
	for _, g := range data.Genres {
		if g.Name != "" {
			genres = append(genres, g.Name)
		}
	}
	poster := ""
	if data.PosterPath != "" {
		poster = c.imageBaseURL + data.PosterPath
	}
	return &ports.TmdbMovieMatch{
		ID:            data.ID,
		Title:         data.Title,
		OriginalTitle: data.OriginalTitle,
		Overview:      data.Overview,
		PosterPath:    poster,
		ReleaseDate:   data.ReleaseDate,
		Genres:        genres,
	}, nil
}

func (c *TmdbClient) store(key string, val *ports.TmdbMovieMatch) {
	c.mu.Lock()
	c.cache[key] = val
	c.mu.Unlock()
}
