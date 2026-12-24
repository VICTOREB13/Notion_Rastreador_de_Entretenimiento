package steam

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// Client implementa ports.SteamClient sobre Steam Web API y Store API.
type Client struct {
	apiKey     string
	baseURL    string
	storeURL   string
	httpClient *http.Client
}

func NewClient(apiKey string, httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 8 * time.Second}
	}
	return &Client{
		apiKey:     apiKey,
		baseURL:    "https://api.steampowered.com",
		storeURL:   "https://store.steampowered.com/api",
		httpClient: httpClient,
	}
}

func (c *Client) WithURLs(baseURL, storeURL string) *Client {
	c.baseURL = strings.TrimRight(baseURL, "/")
	c.storeURL = strings.TrimRight(storeURL, "/")
	return c
}

func (c *Client) GetPlayerSummary(ctx context.Context, steamID string) (ports.SteamPlayerSummary, error) {
	if c.apiKey == "" || steamID == "" {
		return ports.SteamPlayerSummary{SteamID: steamID, PersonaName: "Offline", IsPlaying: false}, nil
	}
	u := fmt.Sprintf("%s/ISteamUser/GetPlayerSummaries/v0002/?key=%s&steamids=%s",
		c.baseURL, url.QueryEscape(c.apiKey), url.QueryEscape(steamID))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return ports.SteamPlayerSummary{SteamID: steamID, PersonaName: "Error", IsError: true}, err
	}
	res, err := c.httpClient.Do(req)
	if err != nil {
		return ports.SteamPlayerSummary{SteamID: steamID, PersonaName: "Error", IsError: true}, nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return ports.SteamPlayerSummary{SteamID: steamID, PersonaName: "Error", IsError: true}, nil
	}
	var payload struct {
		Response struct {
			Players []struct {
				SteamID       string `json:"steamid"`
				PersonaName   string `json:"personaname"`
				GameID        string `json:"gameid"`
				GameExtraInfo string `json:"gameextrainfo"`
			} `json:"players"`
		} `json:"response"`
	}
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil {
		return ports.SteamPlayerSummary{SteamID: steamID, PersonaName: "Error", IsError: true}, nil
	}
	if len(payload.Response.Players) == 0 {
		return ports.SteamPlayerSummary{SteamID: steamID, PersonaName: "Unknown", IsPlaying: false}, nil
	}
	p := payload.Response.Players[0]
	var gameID *int
	if n, err := strconv.Atoi(p.GameID); err == nil && n > 0 {
		gameID = &n
	}
	return ports.SteamPlayerSummary{
		SteamID:       p.SteamID,
		PersonaName:   p.PersonaName,
		IsPlaying:     gameID != nil,
		GameID:        gameID,
		GameExtraInfo: p.GameExtraInfo,
	}, nil
}

func (c *Client) fetchGames(ctx context.Context, path string) ([]ports.SteamOwnedGame, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+path, nil)
	if err != nil {
		return []ports.SteamOwnedGame{}, nil
	}
	res, err := c.httpClient.Do(req)
	if err != nil {
		return []ports.SteamOwnedGame{}, nil
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return []ports.SteamOwnedGame{}, nil
	}
	var payload struct {
		Response struct {
			Games []struct {
				AppID           int    `json:"appid"`
				Name            string `json:"name"`
				PlaytimeForever int    `json:"playtime_forever"`
				ImgIconURL      string `json:"img_icon_url"`
			} `json:"games"`
		} `json:"response"`
	}
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil {
		return []ports.SteamOwnedGame{}, nil
	}
	out := make([]ports.SteamOwnedGame, 0, len(payload.Response.Games))
	for _, g := range payload.Response.Games {
		out = append(out, ports.SteamOwnedGame{
			AppID:           g.AppID,
			Name:            g.Name,
			PlaytimeMinutes: g.PlaytimeForever,
			ImgIconURL:      g.ImgIconURL,
		})
	}
	return out, nil
}

func (c *Client) GetOwnedGames(ctx context.Context, steamID string) ([]ports.SteamOwnedGame, error) {
	if c.apiKey == "" || steamID == "" {
		return []ports.SteamOwnedGame{}, nil
	}
	path := fmt.Sprintf("/IPlayerService/GetOwnedGames/v0001/?key=%s&steamid=%s&include_appinfo=1&format=json",
		url.QueryEscape(c.apiKey), url.QueryEscape(steamID))
	return c.fetchGames(ctx, path)
}

func (c *Client) GetRecentlyPlayedGames(ctx context.Context, steamID string) ([]ports.SteamOwnedGame, error) {
	if c.apiKey == "" || steamID == "" {
		return []ports.SteamOwnedGame{}, nil
	}
	path := fmt.Sprintf("/IPlayerService/GetRecentlyPlayedGames/v0001/?key=%s&steamid=%s&format=json",
		url.QueryEscape(c.apiKey), url.QueryEscape(steamID))
	return c.fetchGames(ctx, path)
}

func (c *Client) GetCombinedGames(ctx context.Context, steamID string) ([]ports.SteamOwnedGame, error) {
	owned, _ := c.GetOwnedGames(ctx, steamID)
	recent, _ := c.GetRecentlyPlayedGames(ctx, steamID)
	merged := make(map[int]ports.SteamOwnedGame, len(owned)+len(recent))
	for _, g := range owned {
		merged[g.AppID] = g
	}
	for _, g := range recent {
		if existing, ok := merged[g.AppID]; ok {
			if g.PlaytimeMinutes > existing.PlaytimeMinutes {
				existing.PlaytimeMinutes = g.PlaytimeMinutes
				merged[g.AppID] = existing
			}
		} else {
			merged[g.AppID] = g
		}
	}
	out := make([]ports.SteamOwnedGame, 0, len(merged))
	for _, g := range merged {
		out = append(out, g)
	}
	return out, nil
}

func (c *Client) GetAppDetails(ctx context.Context, appID int) (*ports.SteamStoreDetails, error) {
	u := fmt.Sprintf("%s/appdetails?appids=%d&l=spanish", c.storeURL, appID)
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
	var payload map[string]struct {
		Success bool `json:"success"`
		Data    struct {
			Name             string `json:"name"`
			HeaderImage      string `json:"header_image"`
			ShortDescription string `json:"short_description"`
			Genres           []struct {
				Description string `json:"description"`
			} `json:"genres"`
		} `json:"data"`
	}
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil {
		return nil, nil
	}
	app, ok := payload[strconv.Itoa(appID)]
	if !ok || !app.Success {
		return nil, nil
	}
	genres := make([]string, 0, len(app.Data.Genres))
	for _, g := range app.Data.Genres {
		if g.Description != "" {
			genres = append(genres, g.Description)
		}
	}
	name := app.Data.Name
	if name == "" {
		name = fmt.Sprintf("App %d", appID)
	}
	return &ports.SteamStoreDetails{
		AppID:            appID,
		Name:             name,
		HeaderImage:      app.Data.HeaderImage,
		Genres:           genres,
		ShortDescription: app.Data.ShortDescription,
	}, nil
}
