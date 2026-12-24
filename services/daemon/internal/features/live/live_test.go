package live

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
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

func TestLive_StartGracePeriodAndClose(t *testing.T) {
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
	svc := NewService(steam, sqlite.NewSessionRepo(db), sqlite.NewDailyPlaytimeRepo(db), sqlite.NewGameRepo(db), nil, "7656", 3*time.Minute, nil)
	svc.now = func() time.Time { return now }

	mux := http.NewServeMux()
	NewHandler(svc).RegisterRoutes(mux)

	// 1. Start session via POST /api/live/check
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

	// 2. Drop signal enters grace period without closing
	steam.summary = ports.SteamPlayerSummary{IsPlaying: false}
	now = now.Add(10 * time.Second)
	st, _ := svc.Check(ctx)
	if !st.IsPlaying || !st.DebounceStatus.InGracePeriod {
		t.Fatalf("expected grace period active, got %+v", st)
	}

	// 3. After grace period expires, session closes
	now = now.Add(3 * time.Minute)
	st, _ = svc.Check(ctx)
	if st.IsPlaying {
		t.Fatalf("expected session closed after grace period, got %+v", st)
	}
}
