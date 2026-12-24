package sync

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type SteamPushStats struct {
	ScannedSteam       int `json:"scannedSteam"`
	UpdatedNotion      int `json:"updatedNotion"`
	CreatedNotion      int `json:"createdNotion"`
	SkippedLowPlaytime int `json:"skippedLowPlaytime"`
	Errors             int `json:"errors"`
	DurationMs         int `json:"durationMs"`
}

// SteamPushService reconcilia cambios locales y de Steam -> Notion (SSoT) en orden Notion-first.
type SteamPushService struct {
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

func (s *SteamPushService) SyncSteamToNotion(ctx context.Context) (SteamPushStats, error) {
	return s.executeFull(ctx)
}

func (s *SteamPushService) executeFull(ctx context.Context) (SteamPushStats, error) {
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
	var steamGames []ports.SteamOwnedGame
	if s.steam != nil && s.steamUserID != "" {
		steamGames, err = s.steam.GetCombinedGames(ctx, s.steamUserID)
		if err != nil {
			slog.Warn("steam_get_combined_games_failed", "error", err)
		}
	}
	stats.ScannedSteam = len(steamGames)
	processed := make(map[string]bool)
	pendingFalse := false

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
				updatedPage, err := s.notion.UpdatePage(ctx, matched.ID, upd.props, upd.cover, upd.icon)
				if err != nil {
					if local != nil {
						_ = s.games.SetPendingPush(ctx, local.ID, true)
					}
					return err
				}
				stats.UpdatedNotion++
				var editedAt *time.Time
				title := extractTitle(matched.Properties)
				if updatedPage != nil {
					editedAt = parseNotionEditedTime(updatedPage.LastEditedTime)
					if t := extractTitle(updatedPage.Properties); t != "" {
						title = t
					}
				}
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
					SteamAppID: sid, PlaytimeForever: math.Max(hours, upd.notionHours), HasPlaytime: true,
					PlaytimeNotion: upd.notionHours, HasPlaytimeNotion: true, HltbMain: upd.hltbMain,
					Status: upd.status, Platform: "PC", PendingPush: &pendingFalse, LastSyncAt: editedAt,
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
		created, err := s.notion.CreatePage(ctx, s.gamesDBID, props, cover, icon)
		if err != nil {
			if local != nil {
				_ = s.games.SetPendingPush(ctx, local.ID, true)
			}
			return err
		}
		if created == nil || created.ID == "" {
			if local != nil {
				_ = s.games.SetPendingPush(ctx, local.ID, true)
			}
			return fmt.Errorf("notion createPage returned empty page ID")
		}
		stats.CreatedNotion++
		newID := created.ID
		lastEditedRaw := created.LastEditedTime
		editedAt := parseNotionEditedTime(created.LastEditedTime)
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
			CoverURL: coverPtr, Genres: genresPtr, Link: linkPtr, Status: status,
			PendingPush: &pendingFalse, LastSyncAt: editedAt,
		})
		idx.add(g.AppID, clean, ports.NotionPageDelta{
			ID: newID, LastEditedTime: lastEditedRaw, Properties: props, Cover: cover, Icon: icon,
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
			stats.Errors++
			slog.Warn("steam_push_game_error", "appId", g.AppID, "title", g.Name, "error", err)
		}
	}

	localAll, _, _ := s.games.List(ctx, ports.GameFilter{All: true})
	for i := range localAll {
		lg := &localAll[i]
		if processed[lg.ID] {
			continue
		}
		isPending := lg.PendingPush ||
			strings.HasPrefix(lg.NotionPageID, "steam-auto-") ||
			math.Round(lg.PlaytimeForever*10) > math.Round(lg.PlaytimeNotion*10) ||
			lg.Status == "Jugando"
		if !isPending || (lg.PlaytimeForever < 0.5 && lg.Status != "Jugando" && !lg.PendingPush) {
			continue
		}
		appID := 0
		if lg.SteamAppID != nil {
			appID = *lg.SteamAppID
		}
		if err := push(ports.SteamOwnedGame{AppID: appID, Name: lg.Title, PlaytimeMinutes: int(math.Round(lg.PlaytimeForever * 60))}, lg.PlaytimeForever, lg); err != nil {
			stats.Errors++
			slog.Warn("steam_push_local_error", "gameId", lg.ID, "title", lg.Title, "error", err)
		}
	}

	stats.DurationMs = int(time.Since(start).Milliseconds())
	if stats.UpdatedNotion+stats.CreatedNotion > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{"type": "games", "updated": stats.UpdatedNotion, "created": stats.CreatedNotion})
	}
	return stats, nil
}
