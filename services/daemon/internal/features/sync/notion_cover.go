package sync

import (
	"context"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
)

func localCoverMissing(path *string) bool {
	if path == nil || strings.TrimSpace(*path) == "" {
		return true
	}
	_, err := os.Stat(*path)
	return err != nil
}

func needsCoverRefresh(existingURL, existingExpiry, existingLocal *string, incoming domain.NotionCoverRef, now time.Time) bool {
	if incoming.URL == "" || !incoming.Ephemeral {
		return false
	}
	if localCoverMissing(existingLocal) {
		return true
	}
	if existingURL == nil || *existingURL != incoming.URL {
		return true
	}
	return domain.IsExpirySoon(existingExpiry, now) || domain.IsExpirySoon(incoming.ExpiryAt, now)
}

func (s *NotionSyncService) downloadAndPersistCover(
	ctx context.Context,
	entity, id, notionPageID string,
	incoming domain.NotionCoverRef,
	now time.Time,
) (*string, *string, *string, bool) {
	if s.cache == nil || incoming.URL == "" || !incoming.Ephemeral {
		return optStr(incoming.URL), nil, incoming.ExpiryAt, false
	}
	ref := incoming
	if domain.IsExpirySoon(ref.ExpiryAt, now) && s.notion != nil && notionPageID != "" && !strings.HasPrefix(notionPageID, "steam-auto-") {
		if freshPage, err := s.notion.GetPage(ctx, notionPageID); err == nil && freshPage != nil {
			if fresh := domain.ExtractNotionCover(freshPage.Properties, freshPage.Cover, freshPage.Icon); fresh.URL != "" {
				ref = fresh
			}
		}
	}
	stored, err := s.cache.FetchAndStore(ctx, entity, id, ref.URL)
	if err != nil {
		slog.Warn("notion_cover_cache_failed", "entity", entity, "id", id, "pageId", notionPageID, "error", err)
		return optStr(ref.URL), nil, ref.ExpiryAt, false
	}
	expiry := domain.FirstNonNil(ref.ExpiryAt, stored.ExpiryAt)
	if entity == "games" {
		_ = s.games.UpdateCoverCache(ctx, id, &ref.URL, &stored.LocalPath, expiry)
	} else {
		_ = s.movies.UpdateCoverCache(ctx, id, &ref.URL, &stored.LocalPath, expiry)
	}
	return &ref.URL, &stored.LocalPath, expiry, true
}

func optStr(s string) *string {
	if s == "" {
		return nil
	}
	cp := s
	return &cp
}
