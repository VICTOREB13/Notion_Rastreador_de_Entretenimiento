package live

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type fakeSteam struct{ summary ports.SteamPlayerSummary }

func (f *fakeSteam) GetOwnedGames(context.Context, string) ([]ports.SteamOwnedGame, error) {
	return nil, nil
}
func (f *fakeSteam) GetRecentlyPlayedGames(context.Context, string) ([]ports.SteamOwnedGame, error) {
	return nil, nil
}
func (f *fakeSteam) GetCombinedGames(context.Context, string) ([]ports.SteamOwnedGame, error) {
	return nil, nil
}
func (f *fakeSteam) GetPlayerSummary(context.Context, string) (ports.SteamPlayerSummary, error) {
	return f.summary, nil
}
func (f *fakeSteam) GetAppDetails(context.Context, int) (*ports.SteamStoreDetails, error) {
	return &ports.SteamStoreDetails{AppID: 1245620, Name: "Elden Ring", Genres: []string{"RPG"}}, nil
}

type countingSessionRepo struct {
	*sqlite.SessionRepo
	touches atomic.Int32
}

func (c *countingSessionRepo) TouchSession(ctx context.Context, sessionID string) error {
	c.touches.Add(1)
	return c.SessionRepo.TouchSession(ctx, sessionID)
}

func TestLive_StartGracePeriodCloseAndTouchThrottle(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "live.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	appID := 1245620
	steam := &fakeSteam{summary: ports.SteamPlayerSummary{IsPlaying: true, GameID: &appID, GameExtraInfo: "Elden Ring"}}
	now := time.Now().UTC()
	sessions := &countingSessionRepo{SessionRepo: sqlite.NewSessionRepo(db)}
	games := sqlite.NewGameRepo(db)
	var syncCalls atomic.Int32
	svc := NewService(steam, sessions, sqlite.NewDailyPlaytimeRepo(db), games, nil, "7656", 3*time.Minute, func(context.Context, string) error {
		syncCalls.Add(1)
		return context.DeadlineExceeded
	})
	svc.now = func() time.Time { return now }

	mux := http.NewServeMux()
	NewHandler(svc).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/live/check", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var resp struct {
		Data StatusResponse `json:"data"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &resp)
	if !resp.Data.IsPlaying || resp.Data.Game == nil || resp.Data.Game.Title != "Elden Ring" {
		t.Fatalf("unexpected live status: %+v", resp.Data)
	}
	if syncCalls.Load() != 1 {
		t.Fatalf("expected synchronous onGameSync call, got %d", syncCalls.Load())
	}
	stored, _ := games.FindByID(ctx, resp.Data.Game.ID)
	if stored == nil || !stored.PendingPush {
		t.Fatalf("expected pendingPush=true when onGameSync fails, got %+v", stored)
	}

	// Throttle HDD: 4 ticks dentro de 5 min no ejecutan TouchSession.
	for i := 1; i <= 4; i++ {
		now = now.Add(1 * time.Minute)
		if _, err := svc.Check(ctx); err != nil {
			t.Fatal(err)
		}
	}
	if got := sessions.touches.Load(); got != 0 {
		t.Fatalf("expected 0 TouchSession writes within 5m window, got %d", got)
	}
	// Al llegar a 5 minutos exactos ejecuta 1 sola escritura TouchSession.
	now = now.Add(1 * time.Minute)
	if _, err := svc.Check(ctx); err != nil {
		t.Fatal(err)
	}
	if got := sessions.touches.Load(); got != 1 {
		t.Fatalf("expected 1 TouchSession write at 5m boundary, got %d", got)
	}

	// Pérdida de señal entra a grace period sin cerrar.
	steam.summary = ports.SteamPlayerSummary{IsPlaying: false}
	now = now.Add(10 * time.Second)
	st, _ := svc.Check(ctx)
	if !st.IsPlaying || !st.DebounceStatus.InGracePeriod {
		t.Fatalf("expected grace period active, got %+v", st)
	}

	// Tras expirar grace period, cierra la sesión.
	now = now.Add(3 * time.Minute)
	st, _ = svc.Check(ctx)
	if st.IsPlaying {
		t.Fatalf("expected session closed after grace period, got %+v", st)
	}
}

func TestLive_StaleThresholdRespectsTouchInterval(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "live-stale.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	appID := 1245620
	steam := &fakeSteam{summary: ports.SteamPlayerSummary{IsPlaying: true, GameID: &appID, GameExtraInfo: "Elden Ring"}}
	now := time.Now().UTC()
	svc := NewService(steam, sqlite.NewSessionRepo(db), sqlite.NewDailyPlaytimeRepo(db), sqlite.NewGameRepo(db), nil, "7656", 60*time.Second, nil)
	svc.now = func() time.Time { return now }

	if st, err := svc.Check(ctx); err != nil || !st.IsPlaying {
		t.Fatalf("expected playing session started, got %+v err=%v", st, err)
	}
	// Tras 4m30s (mayor a gracePeriod*2=2m pero menor a touchInterval+gracePeriod=6m),
	// una sola pérdida de señal debe entrar en grace period y NO truncar como stale.
	now = now.Add(4*time.Minute + 30*time.Second)
	steam.summary = ports.SteamPlayerSummary{IsPlaying: false}
	st, err := svc.Check(ctx)
	if err != nil || !st.IsPlaying || !st.DebounceStatus.InGracePeriod {
		t.Fatalf("expected grace period instead of stale close at 4m30s, got %+v err=%v", st, err)
	}
}
