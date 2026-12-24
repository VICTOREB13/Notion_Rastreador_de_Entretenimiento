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

func (s *SteamPushService) SyncGameToNotion(ctx context.Context, gameID string) (bool, error) {
	if s.gamesDBID == "" || s.notion == nil {
		return false, nil
	}
	local, err := s.games.FindByID(ctx, gameID)
	if err != nil || local == nil {
		return false, err
	}
	if strings.HasPrefix(local.NotionPageID, "steam-auto-") {
		return s.createLocalGameInNotion(ctx, local)
	}
	page, err := s.notion.GetPage(ctx, local.NotionPageID)
	if err != nil {
		_ = s.games.SetPendingPush(ctx, local.ID, true)
		return false, err
	}
	if page == nil || page.Archived {
		res, ferr := s.executeFull(ctx)
		return res.UpdatedNotion > 0 || res.CreatedNotion > 0, ferr
	}
	appID := 0
	if local.SteamAppID != nil {
		appID = *local.SteamAppID
	}
	return s.updateMatchedGame(ctx, *page, local, appID)
}

func (s *SteamPushService) updateMatchedGame(ctx context.Context, page ports.NotionPageDelta, local *domain.Game, appID int) (bool, error) {
	upd := buildUpdatePayload(ctx, page, ports.SteamOwnedGame{AppID: appID, Name: local.Title}, local.PlaytimeForever, local.Status, s.hltb, s.rawg, s.wiki)
	pendingFalse := false
	resolvedTitle := extractTitle(page.Properties)
	if resolvedTitle == "" {
		resolvedTitle = local.Title
	}
	if !upd.needsUpdate {
		if local.PendingPush || local.NotionPageID != page.ID {
			editedAt := parseNotionEditedTime(page.LastEditedTime)
			_, _ = s.games.Upsert(ctx, ports.GameUpsert{
				NotionPageID: page.ID, Title: resolvedTitle, CleanTitle: domain.CleanGameTitle(resolvedTitle),
				SteamAppID: local.SteamAppID, PlaytimeForever: math.Max(local.PlaytimeForever, upd.notionHours), HasPlaytime: true,
				PlaytimeNotion: upd.notionHours, HasPlaytimeNotion: true, HltbMain: upd.hltbMain,
				Status: upd.status, Platform: local.Platform, PendingPush: &pendingFalse, LastSyncAt: editedAt,
			})
		}
		return false, nil
	}
	updatedPage, err := s.notion.UpdatePage(ctx, page.ID, upd.props, upd.cover, upd.icon)
	if err != nil {
		_ = s.games.SetPendingPush(ctx, local.ID, true)
		return false, err
	}
	var editedAt *time.Time
	if updatedPage != nil {
		editedAt = parseNotionEditedTime(updatedPage.LastEditedTime)
		if t := extractTitle(updatedPage.Properties); t != "" {
			resolvedTitle = t
		}
	}
	_, _ = s.games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: page.ID, Title: resolvedTitle, CleanTitle: domain.CleanGameTitle(resolvedTitle),
		SteamAppID: local.SteamAppID, PlaytimeForever: math.Max(local.PlaytimeForever, upd.notionHours), HasPlaytime: true,
		PlaytimeNotion: upd.notionHours, HasPlaytimeNotion: true, HltbMain: upd.hltbMain,
		Status: upd.status, Platform: local.Platform, PendingPush: &pendingFalse, LastSyncAt: editedAt,
	})
	s.broadcaster.Publish("catalog_updated", map[string]any{"type": "games", "updated": 1, "created": 0})
	return true, nil
}

func (s *SteamPushService) createLocalGameInNotion(ctx context.Context, local *domain.Game) (bool, error) {
	appID := 0
	if local.SteamAppID != nil {
		appID = *local.SteamAppID
	}
	// Consultar Notion antes de crear para evitar duplicados si la página ya existe o tras timeout previo.
	pages, err := s.notion.FetchAllPages(ctx, s.gamesDBID)
	if err != nil {
		_ = s.games.SetPendingPush(ctx, local.ID, true)
		return false, err
	}
	if matched := indexNotionPages(pages).match(appID, domain.CleanGameTitle(local.Title), ""); matched != nil {
		return s.updateMatchedGame(ctx, *matched, local, appID)
	}

	g := ports.SteamOwnedGame{AppID: appID, Name: local.Title, PlaytimeMinutes: int(math.Round(local.PlaytimeForever * 60))}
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
	props, cover, icon, status, rounded := buildCreatePayload(g, local.PlaytimeForever, rawgMatch, hltbEst, wikiURL, local.Status)
	created, err := s.notion.CreatePage(ctx, s.gamesDBID, props, cover, icon)
	if err != nil {
		_ = s.games.SetPendingPush(ctx, local.ID, true)
		return false, err
	}
	if created == nil || created.ID == "" {
		_ = s.games.SetPendingPush(ctx, local.ID, true)
		return false, fmt.Errorf("notion createPage returned empty page ID")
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
	pendingFalse := false
	_, _ = s.games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: created.ID, Title: local.Title, CleanTitle: domain.CleanGameTitle(local.Title),
		SteamAppID: local.SteamAppID, PlaytimeForever: rounded, HasPlaytime: true,
		PlaytimeNotion: rounded, HasPlaytimeNotion: true,
		HltbMain: hltbEst.MainHours, HltbCompletionist: hltbEst.CompletionistHours,
		CoverURL: coverPtr, Genres: genresPtr, Link: linkPtr,
		Status: status, Platform: local.Platform, PendingPush: &pendingFalse, LastSyncAt: parseNotionEditedTime(created.LastEditedTime),
	})
	s.broadcaster.Publish("catalog_updated", map[string]any{"type": "games", "updated": 0, "created": 1})
	return true, nil
}

func (s *SteamPushService) retryPending(ctx context.Context) map[string]time.Time {
	pushed := make(map[string]time.Time)
	if s.gamesDBID == "" || s.notion == nil {
		return pushed
	}
	all, _, err := s.games.List(ctx, ports.GameFilter{All: true})
	if err != nil {
		return pushed
	}
	for i := range all {
		if !all[i].PendingPush {
			continue
		}
		if _, err := s.SyncGameToNotion(ctx, all[i].ID); err != nil {
			slog.Warn("steam_pending_push_retry_failed", "gameId", all[i].ID, "error", err)
			continue
		}
		if refreshed, err := s.games.FindByID(ctx, all[i].ID); err == nil && refreshed != nil && !refreshed.PendingPush && refreshed.LastSyncAt != nil && !refreshed.LastSyncAt.IsZero() {
			pushed[refreshed.NotionPageID] = *refreshed.LastSyncAt
		}
	}
	return pushed
}
