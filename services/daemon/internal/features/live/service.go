package live

import (
	"context"
	"encoding/json"
	"log/slog"
	"math"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const defaultTouchInterval = 5 * time.Minute

// Service gestiona monitoreo en vivo de Steam con periodo de gracia, sync Notion-first y throttling HDD.
type Service struct {
	steam         ports.SteamClient
	sessions      ports.SessionRepo
	daily         ports.DailyPlaytimeRepo
	games         ports.GameRepo
	broadcaster   ports.EventBroadcaster
	steamUserID   string
	gracePeriod   time.Duration
	touchInterval time.Duration
	onGameSync    func(ctx context.Context, gameID string) error
	now           func() time.Time

	mu                  sync.Mutex
	candidateDisconnect *time.Time
	lastTouchID         string
	lastTouchAt         time.Time
}

func NewService(
	steam ports.SteamClient,
	sessions ports.SessionRepo,
	daily ports.DailyPlaytimeRepo,
	games ports.GameRepo,
	broadcaster ports.EventBroadcaster,
	steamUserID string,
	gracePeriod time.Duration,
	onGameSync func(ctx context.Context, gameID string) error,
) *Service {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	if gracePeriod <= 0 {
		gracePeriod = 180 * time.Second
	}
	return &Service{
		steam:         steam,
		sessions:      sessions,
		daily:         daily,
		games:         games,
		broadcaster:   broadcaster,
		steamUserID:   steamUserID,
		gracePeriod:   gracePeriod,
		touchInterval: defaultTouchInterval,
		onGameSync:    onGameSync,
		now:           time.Now,
	}
}

func (s *Service) CloseActiveSession(ctx context.Context, sess *domain.GameSession, endedAt time.Time) error {
	if endedAt.Before(sess.StartedAt) {
		endedAt = sess.StartedAt
	}
	dur := int(math.Max(1, math.Round(endedAt.Sub(sess.StartedAt).Minutes())))
	if _, err := s.sessions.CloseSession(ctx, sess.ID, endedAt, dur); err != nil {
		return err
	}
	s.mu.Lock()
	if s.lastTouchID == sess.ID {
		s.lastTouchID = ""
		s.lastTouchAt = time.Time{}
	}
	s.mu.Unlock()

	game := sess.Game
	if game == nil {
		game, _ = s.games.FindByID(ctx, sess.GameID)
	}
	if game != nil {
		updated := math.Round((game.PlaytimeForever+float64(dur)/60.0)*100) / 100
		_, _ = s.games.UpdatePlaytime(ctx, game.ID, updated, nil)
		if game.Status == "Por Jugar" {
			_, _ = s.games.UpdateStatus(ctx, game.ID, "Jugando")
		}
		if s.onGameSync != nil {
			_ = s.games.SetPendingPush(ctx, game.ID, true)
		}
	}
	_, _ = s.daily.RecordPlaytime(ctx, domain.FormatLocalDate(endedAt), sess.GameID, dur)
	if game != nil && s.onGameSync != nil {
		if err := s.onGameSync(ctx, game.ID); err != nil {
			_ = s.games.SetPendingPush(ctx, game.ID, true)
		}
	}
	return nil
}

func (s *Service) Check(ctx context.Context) (StatusResponse, error) {
	if s.steamUserID == "" || s.steam == nil {
		return s.GetStatus(ctx)
	}
	summary, err := s.steam.GetPlayerSummary(ctx, s.steamUserID)
	if err != nil || summary.IsError {
		return s.GetStatus(ctx)
	}
	active, err := s.sessions.FindActiveSession(ctx)
	if err != nil {
		return s.GetStatus(ctx)
	}
	now := s.now()

	if summary.IsPlaying && summary.GameID != nil {
		appID := *summary.GameID
		s.mu.Lock()
		s.candidateDisconnect = nil
		s.mu.Unlock()

		if active != nil {
			same := (active.SteamAppID != nil && *active.SteamAppID == appID) ||
				(active.Game != nil && active.Game.SteamAppID != nil && *active.Game.SteamAppID == appID)
			if same {
				s.maybeTouchSession(ctx, active, now)
				return s.GetStatus(ctx)
			}
			if err := s.CloseActiveSession(ctx, active, now); err != nil {
				slog.Warn("live_close_session_failed", "sessionId", active.ID, "reason", "game_switch", "error", err)
			}
			s.broadcaster.Publish("live_status_updated", map[string]any{"isPlaying": false, "game": nil})
			s.broadcaster.Publish("catalog_updated", map[string]any{"source": "steam_live", "action": "session_closed"})
		}

		game, _ := s.games.FindBySteamAppID(ctx, appID)
		if game == nil && summary.GameExtraInfo != "" {
			game, _ = s.games.FindByCleanTitle(ctx, domain.CleanGameTitle(summary.GameExtraInfo))
		}
		shouldSync := false
		pending := s.onGameSync != nil
		if game == nil {
			details, _ := s.steam.GetAppDetails(ctx, appID)
			title := summary.GameExtraInfo
			var cover *string
			genresJSON := "[]"
			if details != nil {
				if title == "" {
					title = details.Name
				}
				if details.HeaderImage != "" {
					img := details.HeaderImage
					cover = &img
				}
				if b, err := json.Marshal(details.Genres); err == nil {
					genresJSON = string(b)
				}
			}
			if title == "" {
				title = "Steam App"
			}
			game, err = s.games.Upsert(ctx, ports.GameUpsert{
				NotionPageID: "steam-auto-" + strconv.Itoa(appID),
				Title:        title,
				CleanTitle:   domain.CleanGameTitle(title),
				SteamAppID:   &appID,
				Status:       "Jugando",
				Platform:     "PC",
				CoverURL:     cover,
				Genres:       &genresJSON,
				PendingPush:  &pending,
			})
			if err != nil {
				return s.GetStatus(ctx)
			}
			shouldSync = true
		} else if game.Status == "Por Jugar" {
			_, _ = s.games.UpdateStatus(ctx, game.ID, "Jugando")
			if pending {
				_ = s.games.SetPendingPush(ctx, game.ID, true)
			}
			shouldSync = true
		} else if strings.HasPrefix(game.NotionPageID, "steam-auto-") {
			shouldSync = true
		}

		if sess, serr := s.sessions.StartSession(ctx, game.ID, &appID, now); serr == nil && sess != nil {
			s.mu.Lock()
			s.lastTouchID = sess.ID
			s.lastTouchAt = now
			s.mu.Unlock()
		}
		if shouldSync && s.onGameSync != nil {
			if err := s.onGameSync(ctx, game.ID); err != nil {
				_ = s.games.SetPendingPush(ctx, game.ID, true)
			}
		}
		status, err := s.GetStatus(ctx)
		s.broadcaster.Publish("live_status_updated", status)
		s.broadcaster.Publish("catalog_updated", map[string]any{"source": "steam_live", "action": "session_started", "gameId": game.ID})
		return status, err
	}

	if active != nil {
		lastActive := active.UpdatedAt
		s.mu.Lock()
		if s.lastTouchID == active.ID && !s.lastTouchAt.IsZero() {
			lastActive = s.lastTouchAt
		}
		if lastActive.IsZero() {
			lastActive = active.StartedAt
		}
		staleThreshold := s.gracePeriod * 2
		if min := s.touchInterval + s.gracePeriod; min > staleThreshold {
			staleThreshold = min
		}
		if s.candidateDisconnect == nil && now.Sub(lastActive) > staleThreshold {
			s.mu.Unlock()
			if err := s.CloseActiveSession(ctx, active, lastActive); err != nil {
				slog.Warn("live_close_session_failed", "sessionId", active.ID, "reason", "stale_recovery", "error", err)
			}
			s.broadcaster.Publish("live_status_updated", map[string]any{"isPlaying": false, "game": nil})
			s.broadcaster.Publish("catalog_updated", map[string]any{"source": "steam_live", "action": "session_closed"})
			return s.GetStatus(ctx)
		}
		if s.candidateDisconnect == nil {
			ts := now
			s.candidateDisconnect = &ts
			s.mu.Unlock()
		} else if now.Sub(*s.candidateDisconnect) >= s.gracePeriod {
			end := *s.candidateDisconnect
			s.candidateDisconnect = nil
			s.mu.Unlock()
			if err := s.CloseActiveSession(ctx, active, end); err != nil {
				slog.Warn("live_close_session_failed", "sessionId", active.ID, "reason", "grace_expired", "error", err)
			}
			s.broadcaster.Publish("live_status_updated", map[string]any{"isPlaying": false, "game": nil})
			s.broadcaster.Publish("catalog_updated", map[string]any{"source": "steam_live", "action": "session_closed"})
		} else {
			s.mu.Unlock()
		}
	} else {
		s.mu.Lock()
		s.candidateDisconnect = nil
		s.mu.Unlock()
	}
	return s.GetStatus(ctx)
}
