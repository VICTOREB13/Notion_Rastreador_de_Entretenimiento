package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	gosync "sync"
	"syscall"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/ai"
	mediaadapter "github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/media"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/metadata"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/notion"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/steam"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/config"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/analytics"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/backup"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/enrich"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/events"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/games"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/live"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/media"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/movies"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/settings"
	syncfeat "github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/sync"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/scheduler"
)

type gamesSyncAdapter struct{ svc *syncfeat.NotionSyncService }

func (a gamesSyncAdapter) SyncGames(ctx context.Context, force bool) (games.GameSyncStats, error) {
	st, err := a.svc.SyncGames(ctx, force)
	return games.GameSyncStats{
		Processed:      st.Processed,
		Updated:        st.Updated,
		Created:        st.Created,
		GamesProcessed: st.GamesProcessed,
		GamesUpdated:   st.GamesUpdated,
		GamesCreated:   st.GamesCreated,
		DurationMs:     st.DurationMs,
	}, err
}

type moviesSyncAdapter struct{ svc *syncfeat.NotionSyncService }

func (a moviesSyncAdapter) SyncMovies(ctx context.Context, force bool) (movies.MovieSyncStats, error) {
	st, err := a.svc.SyncMovies(ctx, force)
	return movies.MovieSyncStats{
		Processed:       st.Processed,
		Updated:         st.Updated,
		Created:         st.Created,
		MoviesProcessed: st.MoviesProcessed,
		MoviesUpdated:   st.MoviesUpdated,
		MoviesCreated:   st.MoviesCreated,
		DurationMs:      st.DurationMs,
	}, err
}

func main() {
	if err := run(); err != nil {
		slog.Error("daemon_exited_with_error", "error", err)
		os.Exit(1)
	}
}

func run() error {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	cfg := config.Load()
	startedAt := time.Now()
	logger.Info("daemon_boot",
		"host", cfg.Host,
		"port", cfg.Port,
		"env", cfg.NodeEnv,
		"notionConfigured", cfg.NotionToken != "",
		"gamesDbConfigured", cfg.NotionDatabaseIDGames != "",
		"moviesDbConfigured", cfg.NotionDatabaseIDMovies != "",
		"steamConfigured", cfg.SteamKey != "" && cfg.SteamUserID != "",
		"geminiConfigured", cfg.GeminiAPIKey != "",
		"geminiModel", cfg.GeminiDefaultModel,
		"coversDir", cfg.CoversDir,
	)

	db, err := sqlite.Open(cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("sqlite_open_failed: %w", err)
	}
	defer func() { _ = db.Close() }()

	// Repositorios SQLite.
	gameRepo := sqlite.NewGameRepo(db)
	movieRepo := sqlite.NewMovieRepo(db)
	sessionRepo := sqlite.NewSessionRepo(db)
	dailyRepo := sqlite.NewDailyPlaytimeRepo(db)
	aiSettingsRepo := sqlite.NewAiSettingsRepo(db, cfg.GeminiDefaultModel)
	aiEnrichRepo := sqlite.NewAiEnrichmentRepo(db)
	analyticsRepo := sqlite.NewAnalyticsRepo(db, sessionRepo, dailyRepo)
	backupRepo := sqlite.NewBackupRepo(db)

	// Adaptadores externos.
	notionClient := notion.NewClient(cfg.NotionToken, nil)
	steamClient := steam.NewClient(cfg.SteamKey, nil)
	rawgClient := metadata.NewRawgClient(cfg.RawgKey, nil)
	tmdbClient := metadata.NewTmdbClient(cfg.TmdbKey, nil)
	hltbClient := metadata.NewHltbClient(nil)
	wikiClient := metadata.NewWikipediaClient(nil)
	geminiClient := ai.NewGeminiClient(cfg.GeminiAPIKey, cfg.GeminiDefaultModel, nil)
	coverCache := mediaadapter.NewLocalCoverCache(cfg.CoversDir, nil)

	// Hub SSE y servicios de aplicación.
	eventsHub := events.NewHub(10 * time.Second)
	enrichSvc := enrich.NewService(geminiClient, gameRepo, movieRepo, aiEnrichRepo, aiSettingsRepo, eventsHub, cfg.GeminiAPIKey, cfg.GeminiDefaultModel)
	notionSyncSvc := syncfeat.NewNotionSyncService(notionClient, gameRepo, movieRepo, eventsHub, cfg.NotionDatabaseIDGames, cfg.NotionDatabaseIDMovies)
	steamPushSvc := syncfeat.NewSteamPushService(steamClient, notionClient, rawgClient, hltbClient, wikiClient, gameRepo, eventsHub, cfg.SteamUserID, cfg.NotionDatabaseIDGames)
	movieMetaSvc := syncfeat.NewMovieMetadataService(notionClient, tmdbClient, wikiClient, movieRepo, eventsHub, cfg.NotionDatabaseIDMovies)

	var bgWG gosync.WaitGroup
	var onGameSync func(ctx context.Context, gameID string)
	if cfg.NotionToken != "" && cfg.NotionDatabaseIDGames != "" {
		onGameSync = func(ctx context.Context, gameID string) {
			bgWG.Add(1)
			go func() {
				defer bgWG.Done()
				pctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
				defer cancel()
				if _, err := steamPushSvc.SyncGameToNotion(pctx, gameID); err != nil {
					logger.Warn("steam_live_push_error", "gameId", gameID, "error", err)
				}
			}()
		}
	}
	liveSvc := live.NewService(steamClient, sessionRepo, dailyRepo, gameRepo, eventsHub, cfg.SteamUserID, time.Duration(cfg.SteamGracePeriodMs)*time.Millisecond, onGameSync)

	// Registro de rutas HTTP (Go 1.22+ verb patterns sobre mux literal).
	gate := httpx.NewReadinessGate(func(ctx context.Context) bool {
		return sqlite.SchemaReady(ctx, db)
	})
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", gate.Healthz)
	games.NewHandler(gameRepo, aiEnrichRepo, gamesSyncAdapter{notionSyncSvc}, enrichSvc, eventsHub).RegisterRoutes(mux)
	movies.NewHandler(movieRepo, aiEnrichRepo, moviesSyncAdapter{notionSyncSvc}, enrichSvc, eventsHub).RegisterRoutes(mux)
	live.NewHandler(liveSvc).RegisterRoutes(mux)
	syncfeat.NewHandler(notionSyncSvc, steamPushSvc, movieMetaSvc, eventsHub).RegisterRoutes(mux)
	eventsHub.RegisterRoutes(mux)
	enrich.NewHandler(enrichSvc).RegisterRoutes(mux)
	settings.NewHandler(cfg, aiSettingsRepo, geminiClient, startedAt).RegisterRoutes(mux)
	analytics.NewHandler(analyticsRepo).RegisterRoutes(mux)
	backup.NewHandler(backupRepo).RegisterRoutes(mux)
	media.NewHandler(gameRepo, movieRepo, notionClient, coverCache).RegisterRoutes(mux)

	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	srv := &http.Server{
		Addr:              addr,
		Handler:           httpx.Chain(mux, httpx.Recover(logger), httpx.CORS, httpx.Logger(logger), gate.RequireReady),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       255 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	sched := scheduler.New(
		time.Duration(cfg.SteamPollIntervalMs)*time.Millisecond,
		time.Duration(cfg.NotionPollIntervalMs)*time.Millisecond,
		scheduler.Jobs{
			CheckSteam: func(jctx context.Context) error {
				_, err := liveSvc.Check(jctx)
				return err
			},
			SyncCycle: func(jctx context.Context, forceFull bool) error {
				if _, err := notionSyncSvc.SyncGames(jctx, forceFull); err != nil {
					logger.Warn("scheduler_games_sync_error", "error", err)
				}
				if jctx.Err() != nil {
					return jctx.Err()
				}
				if _, err := notionSyncSvc.SyncMovies(jctx, forceFull); err != nil {
					logger.Warn("scheduler_movies_sync_error", "error", err)
				}
				if jctx.Err() != nil {
					return jctx.Err()
				}
				if _, err := steamPushSvc.SyncSteamToNotion(jctx); err != nil {
					logger.Warn("scheduler_steam_push_error", "error", err)
				}
				return nil
			},
		},
		logger,
	)

	srvErrCh := make(chan error, 1)
	go func() {
		logger.Info("http_server_listening", "addr", addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("http_server_error", "error", err)
			srvErrCh <- err
			stop()
		}
	}()

	go func() {
		for ctx.Err() == nil {
			err := sqlite.WaitForDatabase(ctx, db, sqlite.WaitOptions{
				MaxRetries:   20,
				InitialDelay: 2 * time.Second,
				MaxDelay:     15 * time.Second,
				Logger:       logger,
			})
			if err == nil {
				gate.SetReady(true)
				if ctx.Err() == nil {
					sched.Start(ctx)
				}
				return
			}
			if ctx.Err() != nil {
				return
			}
			gate.SetReady(false)
			logger.Warn("sqlite_retry_cycle", "error", err)
			select {
			case <-time.After(15 * time.Second):
			case <-ctx.Done():
				return
			}
		}
	}()

	<-ctx.Done()
	logger.Info("daemon_shutting_down")
	gate.SetReady(false)
	sched.Stop()

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Warn("http_shutdown_error", "error", err)
	}
	bgWG.Wait()
	logger.Info("daemon_stopped")
	select {
	case err := <-srvErrCh:
		return err
	default:
		return nil
	}
}
