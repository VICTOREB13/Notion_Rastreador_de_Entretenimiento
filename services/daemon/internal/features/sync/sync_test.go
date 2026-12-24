package sync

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

type fakeNotion struct {
	pages []ports.NotionPageDelta
}

func (f *fakeNotion) FetchModifiedPages(context.Context, string, time.Time) ([]ports.NotionPageDelta, error) {
	return f.pages, nil
}
func (f *fakeNotion) FetchAllPages(context.Context, string) ([]ports.NotionPageDelta, error) {
	return f.pages, nil
}
func (f *fakeNotion) GetPage(context.Context, string) (*ports.NotionPageDelta, error) {
	return nil, nil
}
func (f *fakeNotion) CreatePage(context.Context, string, map[string]any, map[string]any, map[string]any) (string, error) {
	return "created-page", nil
}
func (f *fakeNotion) UpdatePage(context.Context, string, map[string]any, map[string]any, map[string]any) error {
	return nil
}

func TestSync_NotionPullZeroOverwriteAndTombstone(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "sync.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)

	now := time.Now().UTC().Format(time.RFC3339Nano)
	fn := &fakeNotion{
		pages: []ports.NotionPageDelta{
			{
				ID:             "np-1",
				LastEditedTime: now,
				Properties: map[string]any{
					"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Hollow Knight"}}},
					"Horas Jugadas": map[string]any{"number": 42.5},
					"Estado":        map[string]any{"status": map[string]any{"name": "Jugado"}},
					"Calificación":  map[string]any{"rich_text": []any{map[string]any{"plain_text": "9/10"}}},
				},
			},
		},
	}
	ns := NewNotionSyncService(fn, games, movies, nil, "db-g", "db-m")
	sp := NewSteamPushService(nil, fn, nil, nil, nil, games, nil, "", "")
	mm := NewMovieMetadataService(fn, nil, nil, movies, nil, "")
	mux := http.NewServeMux()
	NewHandler(ns, sp, mm, nil).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/sync/notion", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var resp struct {
		Success bool `json:"success"`
		Data    struct {
			Games GameSyncStats `json:"games"`
		} `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil || !resp.Success || resp.Data.Games.GamesCreated != 1 || resp.Data.Games.Created != 1 || resp.Data.Games.Processed != 1 {
		t.Fatalf("unexpected sync response: %+v (err=%v)", resp, err)
	}
	g, _ := games.FindByNotionPageID(ctx, "np-1")
	if g == nil || g.Status != "Jugado" || g.Rating == nil || *g.Rating != 4.5 {
		t.Fatalf("unexpected game stored: %+v", g)
	}

	// Zero-overwrite check: Notion sends Por Jugar -> local stays Jugado
	fn.pages[0].LastEditedTime = time.Now().UTC().Add(time.Minute).Format(time.RFC3339Nano)
	fn.pages[0].Properties["Estado"] = map[string]any{"status": map[string]any{"name": "Por Jugar"}}
	if _, err := ns.SyncGames(ctx, true); err != nil {
		t.Fatal(err)
	}
	g, _ = games.FindByNotionPageID(ctx, "np-1")
	if g == nil || g.Status != "Jugado" {
		t.Fatalf("expected Jugado lock preserved, got %+v", g)
	}

	// Tombstone check: archived page deletes local row
	fn.pages[0].Archived = true
	if _, err := ns.SyncGames(ctx, true); err != nil {
		t.Fatal(err)
	}
	g, _ = games.FindByNotionPageID(ctx, "np-1")
	if g != nil {
		t.Fatalf("expected tombstone delete, got %+v", g)
	}

	// Unconfigured Notion returns explicit skipped message
	unconfMux := http.NewServeMux()
	NewHandler(NewNotionSyncService(nil, games, movies, nil, "", ""), sp, mm, nil).RegisterRoutes(unconfMux)
	rec = httptest.NewRecorder()
	unconfMux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/sync/notion", nil))
	var skipResp struct {
		Success bool   `json:"success"`
		Skipped bool   `json:"skipped"`
		Message string `json:"message"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &skipResp); err != nil || !skipResp.Success || !skipResp.Skipped {
		t.Fatalf("expected skipped response, got %s (err=%v)", rec.Body.String(), err)
	}

	// MovieMetadataService preserves existing Vista status
	_, _ = movies.Upsert(ctx, ports.MovieUpsert{NotionPageID: "mv-1", Title: "Dune", Status: "Vista"})
	mvNotion := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID:             "mv-1",
			LastEditedTime: now,
			Properties: map[string]any{
				"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Dune"}}},
				"Link":   map[string]any{"url": "https://es.wikipedia.org/wiki/Dune"},
			},
		}},
	}
	mm2 := NewMovieMetadataService(mvNotion, fakeTmdb{}, nil, movies, nil, "db-m")
	if _, err := mm2.EnrichMovies(ctx); err != nil {
		t.Fatal(err)
	}
	mv, _ := movies.FindByNotionPageID(ctx, "mv-1")
	if mv == nil || mv.Status != "Vista" {
		t.Fatalf("expected existing Vista status preserved, got %+v", mv)
	}
}

type fakeTmdb struct{}

func (fakeTmdb) SearchMovie(context.Context, string, *int) (*ports.TmdbMovieMatch, error) {
	return &ports.TmdbMovieMatch{ID: 438631, Title: "Dune", Overview: "Arrakis", PosterPath: "https://image.tmdb.org/t/p/w500/x.jpg", Genres: []string{"Ciencia ficción"}}, nil
}
func (fakeTmdb) GetMovieDetails(context.Context, int, string) (*ports.TmdbMovieMatch, error) {
	return nil, nil
}
