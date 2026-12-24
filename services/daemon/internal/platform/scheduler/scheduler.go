package scheduler

import (
	"context"
	"log/slog"
	"sync"
	"time"
)

// Jobs agrupa las tareas periódicas ejecutadas por el scheduler.
type Jobs struct {
	CheckSteam func(ctx context.Context) error
	SyncCycle  func(ctx context.Context, forceFull bool) error
}

// Scheduler coordina workers en goroutines cancelables sin solapamiento.
type Scheduler struct {
	steamInterval  time.Duration
	notionInterval time.Duration
	initialSteam   time.Duration
	bootstrapDelay time.Duration
	jobs           Jobs
	logger         *slog.Logger

	mu      sync.Mutex
	steamMu sync.Mutex
	syncMu  sync.Mutex
	running bool
	cancel  context.CancelFunc
	wg      sync.WaitGroup
}

func New(steamInterval, notionInterval time.Duration, jobs Jobs, logger *slog.Logger) *Scheduler {
	if logger == nil {
		logger = slog.Default()
	}
	if steamInterval <= 0 {
		steamInterval = 60 * time.Second
	}
	if notionInterval <= 0 {
		notionInterval = 120 * time.Second
	}
	return &Scheduler{
		steamInterval:  steamInterval,
		notionInterval: notionInterval,
		initialSteam:   2 * time.Second,
		bootstrapDelay: 3 * time.Second,
		jobs:           jobs,
		logger:         logger,
	}
}

// Start inicia las goroutines de monitoreo Steam y sincronización bidireccional Notion.
func (s *Scheduler) Start(parent context.Context) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.running {
		return
	}
	ctx, cancel := context.WithCancel(parent)
	s.cancel = cancel
	s.running = true

	s.logger.Info("scheduler_started",
		"steamIntervalMs", s.steamInterval.Milliseconds(),
		"notionIntervalMs", s.notionInterval.Milliseconds(),
	)

	s.wg.Add(2)
	go s.runSteamLoop(ctx)
	go s.runSyncLoop(ctx)
}

// Stop cancela el contexto y espera el cierre ordenado de los workers activos.
func (s *Scheduler) Stop() {
	s.mu.Lock()
	if !s.running {
		s.mu.Unlock()
		return
	}
	cancel := s.cancel
	s.running = false
	s.mu.Unlock()

	cancel()
	s.wg.Wait()
	s.logger.Info("scheduler_stopped")
}

func (s *Scheduler) runSteam(ctx context.Context) {
	if s.jobs.CheckSteam == nil || !s.steamMu.TryLock() {
		return
	}
	defer s.steamMu.Unlock()
	if err := s.jobs.CheckSteam(ctx); err != nil && ctx.Err() == nil {
		s.logger.Warn("steam_check_error", "error", err)
	}
}

func (s *Scheduler) runSync(ctx context.Context, forceFull bool) {
	if s.jobs.SyncCycle == nil || !s.syncMu.TryLock() {
		return
	}
	defer s.syncMu.Unlock()
	if err := s.jobs.SyncCycle(ctx, forceFull); err != nil && ctx.Err() == nil {
		s.logger.Warn("sync_cycle_error", "error", err)
	}
}

func (s *Scheduler) runSteamLoop(ctx context.Context) {
	defer s.wg.Done()
	select {
	case <-time.After(s.initialSteam):
		s.runSteam(ctx)
	case <-ctx.Done():
		return
	}
	ticker := time.NewTicker(s.steamInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			s.runSteam(ctx)
		case <-ctx.Done():
			return
		}
	}
}

func (s *Scheduler) runSyncLoop(ctx context.Context) {
	defer s.wg.Done()
	select {
	case <-time.After(s.bootstrapDelay):
		s.logger.Info("scheduler_bootstrap_sync")
		s.runSync(ctx, false)
	case <-ctx.Done():
		return
	}
	ticker := time.NewTicker(s.notionInterval)
	defer ticker.Stop()
	cycle := 0
	for {
		select {
		case <-ticker.C:
			cycle++
			s.runSync(ctx, cycle%10 == 0)
		case <-ctx.Done():
			return
		}
	}
}
