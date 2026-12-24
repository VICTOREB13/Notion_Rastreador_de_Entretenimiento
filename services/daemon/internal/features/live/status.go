package live

import (
	"context"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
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

func (s *Service) maybeTouchSession(ctx context.Context, active *domain.GameSession, now time.Time) {
	s.mu.Lock()
	last := s.lastTouchAt
	if s.lastTouchID != active.ID {
		last = active.UpdatedAt
	}
	due := last.IsZero() || now.Sub(last) >= s.touchInterval
	s.mu.Unlock()
	if !due {
		return
	}
	if err := s.sessions.TouchSession(ctx, active.ID); err == nil {
		s.mu.Lock()
		s.lastTouchID = active.ID
		s.lastTouchAt = now
		s.mu.Unlock()
	}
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
	cover := domain.ResolveDisplayCoverURL("game", active.Game.ID, active.Game.CoverURL, active.Game.CoverExpiryAt, active.Game.CoverLocalPath)
	return StatusResponse{
		IsPlaying: true,
		Game: &StatusGame{
			ID:               active.Game.ID,
			Title:            active.Game.Title,
			SteamAppID:       appID,
			CoverURL:         cover,
			SessionStartedAt: active.StartedAt.UTC().Format(time.RFC3339Nano),
			SessionMinutes:   mins,
		},
		DebounceStatus: db,
	}, nil
}
