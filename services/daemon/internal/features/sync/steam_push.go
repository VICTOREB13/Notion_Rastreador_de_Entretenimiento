package sync

import (
	"context"
	"encoding/json"
	"math"
	"strings"
	gosync "sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type SteamPushStats struct {
	ScannedSteam       int `json:"scannedSteam"`
	UpdatedNotion      int `json:"updatedNotion"`
	CreatedNotion      int `json:"createdNotion"`
	SkippedLowPlaytime int `json:"skippedLowPlaytime"`
	DurationMs         int `json:"durationMs"`
}

// SteamPushService reconcilia cambios locales y de Steam -> Notion (SSoT) de forma serializada.
type SteamPushService struct {
	mu          gosync.Mutex
	steam       ports.SteamClient
	notion      ports.NotionClient
	rawg        ports.RawgClient
	hltb        ports.HltbClient
	wiki        ports.WikipediaClient
	games       ports.GameRepo
	broadcaster ports.EventBroadcaster
	steamUserID string
	gamesDBID   string
}

func NewSteamPushService(
	steam ports.SteamClient,
	notion ports.NotionClient,
	rawg ports.RawgClient,
	hltb ports.HltbClient,
	wiki ports.WikipediaClient,
	games ports.GameRepo,
	broadcaster ports.EventBroadcaster,
	steamUserID, gamesDBID string,
) *SteamPushService {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &SteamPushService{
		steam: steam, notion: notion, rawg: rawg, hltb: hltb, wiki: wiki,
		games: games, broadcaster: broadcaster, steamUserID: steamUserID, gamesDBID: gamesDBID,
	}
}

func currentMinuteFloor() time.Time {
	return time.Now().UTC().Truncate(time.Minute)
}

func (s *SteamPushService) SyncGameToNotion(ctx context.Context, gameID string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.gamesDBID == "" || s.notion == nil {
		return false, nil
	}
	local, err := s.games.FindByID(ctx, gameID)
	if err != nil || local == nil {
		return false, err
	}
	if strings.HasPrefix(local.NotionPageID, "steam-auto-") {
		res, err := s.executeFullLocked(ctx)
		return res.UpdatedNotion > 0 || res.CreatedNotion > 0, err
	}
	page, err := s.notion.GetPage(ctx, local.NotionPageID)
	if err != nil {
		return false, err
	}
	if page == nil || page.Archived {
		res, err := s.executeFullLocked(ctx)
		return res.UpdatedNotion > 0 || res.CreatedNotion > 0, err
	}
	appID := 0
	if local.SteamAppID != nil {
		appID = *local.SteamAppID
	}
	upd := buildUpdatePayload(ctx, *page, ports.SteamOwnedGame{AppID: appID, Name: local.Title}, local.PlaytimeForever, local.Status, s.hltb, s.rawg, s.wiki)
	if !upd.needsUpdate {
		return false, nil
	}
	if err := s.notion.UpdatePage(ctx, page.ID, upd.props, upd.cover, upd.icon); err != nil {
		return false, err
	}
	floor := currentMinuteFloor()
	resolvedTitle := extractTitle(page.Properties)
	if resolvedTitle == "" {
		resolvedTitle = local.Title
	}
	_, _ = s.games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: page.ID, Title: resolvedTitle, CleanTitle: domain.CleanGameTitle(resolvedTitle),
		SteamAppID: local.SteamAppID, PlaytimeForever: math.Max(local.PlaytimeForever, upd.roundedHours), HasPlaytime: true,
		PlaytimeNotion: upd.roundedHours, HasPlaytimeNotion: true, HltbMain: upd.hltbMain,
		Status: upd.status, Platform: local.Platform, LastSyncAt: &floor,
	})
	s.broadcaster.Publish("catalog_updated", map[string]any{"type": "games", "updated": 1, "created": 0})
	return true, nil
}

func (s *SteamPushService) SyncSteamToNotion(ctx context.Context) (SteamPushStats, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.executeFullLocked(ctx)
}

func (s *SteamPushService) executeFullLocked(ctx context.Context) (SteamPushStats, error) {
	start := time.Now()
	stats := SteamPushStats{}
	if s.gamesDBID == "" || s.notion == nil {
		return stats, nil
	}
	pages, err := s.notion.FetchAllPages(ctx, s.gamesDBID)
	if err != nil {
		return stats, err
	}
	idx := indexNotionPages(pages)
	steamGames, _ := s.steam.GetCombinedGames(ctx, s.steamUserID)
	stats.ScannedSteam = len(steamGames)
	processed := make(map[string]bool)

	push := func(g ports.SteamOwnedGame, hours float64, local *domain.Game) error {
		if local != nil {
			processed[local.ID] = true
		}
		clean := domain.CleanGameTitle(g.Name)
		localPageID, localStatus := "", ""
		if local != nil {
			localPageID, localStatus = local.NotionPageID, local.Status
		}
		if matched := idx.match(g.AppID, clean, localPageID); matched != nil {
			upd := buildUpdatePayload(ctx, *matched, g, hours, localStatus, s.hltb, s.rawg, s.wiki)
			if upd.needsUpdate {
				if err := s.notion.UpdatePage(ctx, matched.ID, upd.props, upd.cover, upd.icon); err != nil {
					return err
				}
				stats.UpdatedNotion++
				floor := currentMinuteFloor()
				title := extractTitle(matched.Properties)
				if title == "" {
					title = g.Name
				}
				var sid *int
				if g.AppID > 0 {
					v := g.AppID
					sid = &v
				}
				_, _ = s.games.Upsert(ctx, ports.GameUpsert{
					NotionPageID: matched.ID, Title: title, CleanTitle: domain.CleanGameTitle(title),
					SteamAppID: sid, PlaytimeForever: upd.roundedHours, HasPlaytime: true,
					PlaytimeNotion: upd.roundedHours, HasPlaytimeNotion: true, HltbMain: upd.hltbMain,
					Status: upd.status, Platform: "PC", LastSyncAt: &floor,
				})
			} else {
				s.reconcileUnchangedMatch(ctx, *matched, g, upd, local)
			}
			return nil
		}
		var rawgMatch *ports.RawgGameMatch
		if s.rawg != nil {
			rawgMatch, _ = s.rawg.SearchGame(ctx, g.Name)
		}
		var hltbEst ports.HltbEstimate
		if s.hltb != nil {
			hltbEst, _ = s.hltb.SearchDuration(ctx, g.Name)
		}
		wikiURL := ""
		if s.wiki != nil {
			wikiURL, _ = s.wiki.SearchGameWikiURL(ctx, g.Name)
		}
		props, cover, icon, status, rounded := buildCreatePayload(g, hours, rawgMatch, hltbEst, wikiURL, localStatus)
		newID, err := s.notion.CreatePage(ctx, s.gamesDBID, props, cover, icon)
		if err != nil {
			return err
		}
		stats.CreatedNotion++
		floor := currentMinuteFloor()
		var sid *int
		if g.AppID > 0 {
			v := g.AppID
			sid = &v
		}
		var coverPtr, linkPtr, genresPtr *string
		if rawgMatch != nil {
			if rawgMatch.BackgroundImage != "" {
				c := rawgMatch.BackgroundImage
				coverPtr = &c
			}
			if len(rawgMatch.Genres) > 0 {
				b, _ := json.Marshal(rawgMatch.Genres)
				gs := string(b)
				genresPtr = &gs
			}
		}
		if wikiURL != "" {
			l := wikiURL
			linkPtr = &l
		}
		_, _ = s.games.Upsert(ctx, ports.GameUpsert{
			NotionPageID: newID, Title: g.Name, CleanTitle: clean, SteamAppID: sid,
			PlaytimeForever: rounded, HasPlaytime: true, PlaytimeNotion: rounded, HasPlaytimeNotion: true,
			HltbMain: hltbEst.MainHours, HltbCompletionist: hltbEst.CompletionistHours,
			CoverURL: coverPtr, Genres: genresPtr, Link: linkPtr, Status: status, LastSyncAt: &floor,
		})
		idx.add(g.AppID, clean, ports.NotionPageDelta{
			ID: newID, LastEditedTime: time.Now().UTC().Format(time.RFC3339Nano),
			Properties: props, Cover: cover, Icon: icon,
		})
		return nil
	}

	for _, g := range steamGames {
		local, _ := s.games.FindBySteamAppID(ctx, g.AppID)
		if local == nil {
			local, _ = s.games.FindByCleanTitle(ctx, domain.CleanGameTitle(g.Name))
		}
		eff := float64(g.PlaytimeMinutes) / 60.0
		if local != nil && local.PlaytimeForever > eff {
			eff = local.PlaytimeForever
		}
		unsynced := local != nil && math.Round(local.PlaytimeForever*10) > math.Round(local.PlaytimeNotion*10)
		if eff < 0.5 && (local == nil || local.Status != "Jugando") && !unsynced {
			stats.SkippedLowPlaytime++
			continue
		}
		if err := push(g, eff, local); err != nil {
			return stats, err
		}
	}

	localAll, _, _ := s.games.List(ctx, ports.GameFilter{All: true})
	for i := range localAll {
		lg := &localAll[i]
		if processed[lg.ID] {
			continue
		}
		isPending := strings.HasPrefix(lg.NotionPageID, "steam-auto-") ||
			math.Round(lg.PlaytimeForever*10) > math.Round(lg.PlaytimeNotion*10) ||
			lg.Status == "Jugando"
		if !isPending || (lg.PlaytimeForever < 0.5 && lg.Status != "Jugando") {
			continue
		}
		appID := 0
		if lg.SteamAppID != nil {
			appID = *lg.SteamAppID
		}
		if err := push(ports.SteamOwnedGame{AppID: appID, Name: lg.Title, PlaytimeMinutes: int(math.Round(lg.PlaytimeForever * 60))}, lg.PlaytimeForever, lg); err != nil {
			return stats, err
		}
	}

	stats.DurationMs = int(time.Since(start).Milliseconds())
	s.broadcaster.Publish("catalog_updated", map[string]any{"type": "games", "updated": stats.UpdatedNotion, "created": stats.CreatedNotion})
	return stats, nil
}
