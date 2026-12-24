package games

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/enrich"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type fakeSyncer struct{ forced bool }

func (f *fakeSyncer) SyncGames(_ context.Context, forceFull bool) (GameSyncStats, error) {
	f.forced = forceFull
	return GameSyncStats{GamesProcessed: 3, GamesUpdated: 1, GamesCreated: 2, DurationMs: 12}, nil
}

type fakeEnricher struct{}

func (fakeEnricher) GetEnrichment(context.Context, string, string) (*domain.AiEnrichmentResult, error) {
	return nil, nil
}
func (fakeEnricher) EnrichGame(_ context.Context, id string, _ enrich.EnrichOptions) (*enrich.EnrichedGameOutcome, error) {
	return nil, enrich.ErrNotFound
}

func TestGames_ListSlugLookupAndSync(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "games.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	repo := sqlite.NewGameRepo(db)
	enRepo := sqlite.NewAiEnrichmentRepo(db)
	genres := `["RPG","Acción"]`
	g, err := repo.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "pg-1", Title: "Cyberpunk 2077", Genres: &genres, Status: "Jugado",
	})
	if err != nil {
		t.Fatal(err)
	}
	syncer := &fakeSyncer{}
	mux := http.NewServeMux()
	NewHandler(repo, enRepo, syncer, fakeEnricher{}, nil).RegisterRoutes(mux)

	// 1. Boundary: missing game -> 404
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/games/does-not-exist", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec.Code)
	}

	// 2. Happy path: GET /api/games returns parsed genres & pagination
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/games?all=true", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var listResp struct {
		Success    bool             `json:"success"`
		Data       []domain.GameDTO `json:"data"`
		Pagination map[string]int   `json:"pagination"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &listResp); err != nil {
		t.Fatal(err)
	}
	if !listResp.Success || len(listResp.Data) != 1 || listResp.Pagination["total"] != 1 || listResp.Pagination["limit"] != 1 {
		t.Fatalf("unexpected list response: %+v", listResp)
	}
	if len(listResp.Data[0].Genres) != 2 || len(listResp.Data[0].NotionGenres) != 2 {
		t.Fatalf("expected fallback notionGenres=genres, got %+v", listResp.Data[0])
	}

	// 3. Edge: lookup by cleanTitle slug & POST /api/games/sync
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/games/cyberpunk-2077", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected slug lookup 200, got %d (game id=%s)", rec.Code, g.ID)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/games/sync", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected sync 200, got %d", rec.Code)
	}
}
