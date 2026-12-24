package live

import (
	"context"
	"encoding/json"
	"math"
	"sync"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type StatusGame struct {
	ID               string  `json:"id"`
	Title            string  `json:"title"`
	SteamAppID       int     `json:"steamAppId"`
	CoverURL         *string `json:"coverUrl"`
	SessionStartedAt string  `json:"sessionStartedAt"`
	SessionMinutes   int     `json:"sessionMinutes"`
}

type DebounceStatus struct {
	InGracePeriod               bool `json:"inGracePeriod"`
	GracePeriodRemainingSeconds int  `json:"gracePeriodRemainingSeconds"`
}

type StatusResponse struct {
	IsPlaying      bool           `json:"isPlaying"`
	Game           *StatusGame    `json:"game"`
	DebounceStatus DebounceStatus `json:"debounceStatus"`
}

// Service gestiona monitoreo en vivo de Steam con periodo de gracia y cierre de sesiones.
type Service struct {
	steam        ports.SteamClient
	sessions     ports.SessionRepo
	daily        ports.DailyPlaytimeRepo
	games        ports.GameRepo
	broadcaster  ports.EventBroadcaster
	steamUserID  string
	gracePeriod  time.Duration
	onGameSync   func(ctx context.Context, gameID string)
	now          func() time.Time

	mu                  sync.Mutex
	candidateDisconnect *time.Time
}

func NewService(
	steam ports.SteamClient,
	sessions ports.SessionRepo,
	daily ports.DailyPlaytimeRepo,
	games ports.GameRepo,
	broadcaster ports.EventBroadcaster,
	steamUserID string,
	gracePeriod time.Duration,
	onGameSync func(ctx context.Context, gameID string),
) *Service {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	if gracePeriod <= 0 {
		gracePeriod = 180 * time.Second
	}
	return &Service{
		steam:       steam,
		sessions:    sessions,
		daily:       daily,
		games:       games,
		broadcaster: broadcaster,
		steamUserID: steamUserID,
		gracePeriod: gracePeriod,
		onGameSync:  onGameSync,
		now:         time.Now,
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
	}
	_, _ = s.daily.RecordPlaytime(ctx, domain.FormatLocalDate(endedAt), sess.GameID, dur)
	if game != nil && s.onGameSync != nil {
		s.onGameSync(ctx, game.ID)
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
				_ = s.sessions.TouchSession(ctx, active.ID)
				return s.GetStatus(ctx)
			}
			_ = s.CloseActiveSession(ctx, active, now)
			s.broadcaster.Publish("live_status_updated", map[string]any{"isPlaying": false, "game": nil})
			s.broadcaster.Publish("catalog_updated", map[string]any{"source": "steam_live", "action": "session_closed"})
		}

		game, _ := s.games.FindBySteamAppID(ctx, appID)
		if game == nil && summary.GameExtraInfo != "" {
			game, _ = s.games.FindByCleanTitle(ctx, domain.CleanGameTitle(summary.GameExtraInfo))
		}
		shouldSync := false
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
				NotionPageID: "steam-auto-" + itoa(appID),
				Title:        title,
				CleanTitle:   domain.CleanGameTitle(title),
				SteamAppID:   &appID,
				Status:       "Jugando",
				Platform:     "PC",
				CoverURL:     cover,
				Genres:       &genresJSON,
			})
			if err != nil {
				return s.GetStatus(ctx)
			}
			shouldSync = true
		} else if game.Status == "Por Jugar" {
			_, _ = s.games.UpdateStatus(ctx, game.ID, "Jugando")
			shouldSync = true
		} else if len(game.NotionPageID) >= 11 && game.NotionPageID[:11] == "steam-auto-" {
			shouldSync = true
		}

		_, _ = s.sessions.StartSession(ctx, game.ID, &appID, now)
		if shouldSync && s.onGameSync != nil {
			s.onGameSync(ctx, game.ID)
		}
		status, err := s.GetStatus(ctx)
		s.broadcaster.Publish("live_status_updated", status)
		s.broadcaster.Publish("catalog_updated", map[string]any{"source": "steam_live", "action": "session_started", "gameId": game.ID})
		return status, err
	}

	if active != nil {
		lastActive := active.UpdatedAt
		if lastActive.IsZero() {
			lastActive = active.StartedAt
		}
		s.mu.Lock()
		if s.candidateDisconnect == nil && now.Sub(lastActive) > s.gracePeriod*2 {
			s.mu.Unlock()
			_ = s.CloseActiveSession(ctx, active, lastActive)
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
			_ = s.CloseActiveSession(ctx, active, end)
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

func (s *Service) GetStatus(ctx context.Context) (StatusResponse, error) {
	active, err := s.sessions.FindActiveSession(ctx)
	if err != nil || active == nil || active.Game == nil {
		return StatusResponse{IsPlaying: false, Game: nil}, err
	}
	now := s.now()
	mins := int(math.Max(1, math.Round(now.Sub(active.StartedAt).Minutes())))
	appID := 0
	if active.SteamAppID != nil {
		appID = *active.SteamAppID
	} else if active.Game.SteamAppID != nil {
		appID = *active.Game.SteamAppID
	}
	var db DebounceStatus
	s.mu.Lock()
	if s.candidateDisconnect != nil {
		db.InGracePeriod = true
		rem := s.gracePeriod - now.Sub(*s.candidateDisconnect)
		if rem > 0 {
			db.GracePeriodRemainingSeconds = int(math.Ceil(rem.Seconds()))
		}
	}
	s.mu.Unlock()
	return StatusResponse{
		IsPlaying: true,
		Game: &StatusGame{
			ID:               active.Game.ID,
			Title:            active.Game.Title,
			SteamAppID:       appID,
			CoverURL:         active.Game.CoverURL,
			SessionStartedAt: active.StartedAt.UTC().Format(time.RFC3339Nano),
			SessionMinutes:   mins,
		},
		DebounceStatus: db,
	}, nil
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
