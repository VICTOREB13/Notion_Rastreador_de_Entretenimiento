package sync

import (
	"context"
	gosync "sync"
)

// SyncCoordinator serializa con un único mutex global todas las lecturas/escrituras de reconciliación Notion-First.
type SyncCoordinator struct {
	mu         gosync.Mutex
	notionSync *NotionSyncService
	steamPush  *SteamPushService
	movieMeta  *MovieMetadataService
}

func NewCoordinator(ns *NotionSyncService, sp *SteamPushService, mm *MovieMetadataService) *SyncCoordinator {
	return &SyncCoordinator{
		notionSync: ns,
		steamPush:  sp,
		movieMeta:  mm,
	}
}

func (c *SyncCoordinator) IsNotionConfigured() bool {
	return c.notionSync != nil && c.notionSync.IsConfigured()
}

func (c *SyncCoordinator) SyncGames(ctx context.Context, forceFullSync bool) (GameSyncStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	var justPushed map[string]bool
	if c.steamPush != nil {
		justPushed = c.steamPush.retryPending(ctx)
	}
	if c.notionSync == nil {
		return GameSyncStats{}, nil
	}
	return c.notionSync.syncGamesExcluding(ctx, forceFullSync, justPushed)
}

func (c *SyncCoordinator) SyncMovies(ctx context.Context, forceFullSync bool) (MovieSyncStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.notionSync == nil {
		return MovieSyncStats{}, nil
	}
	return c.notionSync.SyncMovies(ctx, forceFullSync)
}

func (c *SyncCoordinator) SyncAllNotion(ctx context.Context, forceFullSync bool) (GameSyncStats, MovieSyncStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	var justPushed map[string]bool
	if c.steamPush != nil {
		justPushed = c.steamPush.retryPending(ctx)
	}
	if c.notionSync == nil {
		return GameSyncStats{}, MovieSyncStats{}, nil
	}
	gStats, err := c.notionSync.syncGamesExcluding(ctx, forceFullSync, justPushed)
	if err != nil {
		return gStats, MovieSyncStats{}, err
	}
	mStats, err := c.notionSync.SyncMovies(ctx, forceFullSync)
	return gStats, mStats, err
}

func (c *SyncCoordinator) SyncSteamToNotion(ctx context.Context) (SteamPushStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.steamPush == nil {
		return SteamPushStats{}, nil
	}
	return c.steamPush.SyncSteamToNotion(ctx)
}

func (c *SyncCoordinator) SyncSingleGameToNotion(ctx context.Context, gameID string) (bool, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.steamPush == nil {
		return false, nil
	}
	return c.steamPush.SyncGameToNotion(ctx, gameID)
}

func (c *SyncCoordinator) EnrichMovies(ctx context.Context) (MovieEnrichStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.movieMeta == nil {
		return MovieEnrichStats{}, nil
	}
	return c.movieMeta.EnrichMovies(ctx)
}

func (c *SyncCoordinator) TriggerFull(ctx context.Context) (SteamPushStats, MovieEnrichStats, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	var gStats SteamPushStats
	var mStats MovieEnrichStats
	var err error
	if c.steamPush != nil {
		gStats, err = c.steamPush.SyncSteamToNotion(ctx)
		if err != nil {
			return gStats, mStats, err
		}
	}
	if c.movieMeta != nil {
		mStats, err = c.movieMeta.EnrichMovies(ctx)
	}
	return gStats, mStats, err
}
