package sync

import (
	"context"
	"time"
)

// SyncCoordinator serializa con un semáforo cancelable por contexto todas las operaciones de reconciliación Notion-First.
type SyncCoordinator struct {
	sem        chan struct{}
	notionSync *NotionSyncService
	steamPush  *SteamPushService
	movieMeta  *MovieMetadataService
}

func NewCoordinator(ns *NotionSyncService, sp *SteamPushService, mm *MovieMetadataService) *SyncCoordinator {
	return &SyncCoordinator{
		sem:        make(chan struct{}, 1),
		notionSync: ns,
		steamPush:  sp,
		movieMeta:  mm,
	}
}

func (c *SyncCoordinator) acquire(ctx context.Context) (func(), error) {
	if ctx == nil {
		ctx = context.Background()
	}
	select {
	case c.sem <- struct{}{}:
		return func() { <-c.sem }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func (c *SyncCoordinator) IsNotionConfigured() bool {
	return c.notionSync != nil && c.notionSync.IsConfigured()
}

func (c *SyncCoordinator) SyncGames(ctx context.Context, forceFullSync bool) (GameSyncStats, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return GameSyncStats{}, err
	}
	defer release()
	var pushedEditedAt map[string]time.Time
	if c.steamPush != nil {
		pushedEditedAt = c.steamPush.retryPending(ctx)
	}
	if c.notionSync == nil {
		return GameSyncStats{}, nil
	}
	return c.notionSync.syncGamesExcluding(ctx, forceFullSync, pushedEditedAt)
}

func (c *SyncCoordinator) SyncMovies(ctx context.Context, forceFullSync bool) (MovieSyncStats, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return MovieSyncStats{}, err
	}
	defer release()
	if c.notionSync == nil {
		return MovieSyncStats{}, nil
	}
	return c.notionSync.SyncMovies(ctx, forceFullSync)
}

func (c *SyncCoordinator) SyncAllNotion(ctx context.Context, forceFullSync bool) (GameSyncStats, MovieSyncStats, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return GameSyncStats{}, MovieSyncStats{}, err
	}
	defer release()
	var pushedEditedAt map[string]time.Time
	if c.steamPush != nil {
		pushedEditedAt = c.steamPush.retryPending(ctx)
	}
	if c.notionSync == nil {
		return GameSyncStats{}, MovieSyncStats{}, nil
	}
	gStats, err := c.notionSync.syncGamesExcluding(ctx, forceFullSync, pushedEditedAt)
	if err != nil {
		return gStats, MovieSyncStats{}, err
	}
	mStats, err := c.notionSync.SyncMovies(ctx, forceFullSync)
	return gStats, mStats, err
}

func (c *SyncCoordinator) SyncSteamToNotion(ctx context.Context) (SteamPushStats, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return SteamPushStats{}, err
	}
	defer release()
	if c.steamPush == nil {
		return SteamPushStats{}, nil
	}
	return c.steamPush.SyncSteamToNotion(ctx)
}

func (c *SyncCoordinator) SyncSingleGameToNotion(ctx context.Context, gameID string) (bool, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return false, err
	}
	defer release()
	if c.steamPush == nil {
		return false, nil
	}
	return c.steamPush.SyncGameToNotion(ctx, gameID)
}

func (c *SyncCoordinator) EnrichMovies(ctx context.Context) (MovieEnrichStats, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return MovieEnrichStats{}, err
	}
	defer release()
	if c.movieMeta == nil {
		return MovieEnrichStats{}, nil
	}
	return c.movieMeta.EnrichMovies(ctx)
}

func (c *SyncCoordinator) TriggerFull(ctx context.Context) (SteamPushStats, MovieEnrichStats, error) {
	release, err := c.acquire(ctx)
	if err != nil {
		return SteamPushStats{}, MovieEnrichStats{}, err
	}
	defer release()
	var gStats SteamPushStats
	var mStats MovieEnrichStats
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
