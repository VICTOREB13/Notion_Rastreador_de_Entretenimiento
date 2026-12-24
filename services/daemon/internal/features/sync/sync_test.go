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
	pages          []ports.NotionPageDelta
	blocksByPage   map[string][]ports.NotionBlock
	blockCalls     int
	updateFn       func(ctx context.Context, pageID string, props map[string]any, cover, icon map[string]any) (*ports.NotionPageDelta, error)
	createFn       func(ctx context.Context, dbID string, props map[string]any, cover, icon map[string]any) (*ports.NotionPageDelta, error)
	getPageFn      func(ctx context.Context, pageID string) (*ports.NotionPageDelta, error)
	lastUpdateBody map[string]any
}

func (f *fakeNotion) FetchModifiedPages(context.Context, string, time.Time) ([]ports.NotionPageDelta, error) {
	return f.pages, nil
}
func (f *fakeNotion) FetchAllPages(context.Context, string) ([]ports.NotionPageDelta, error) {
	return f.pages, nil
}
func (f *fakeNotion) FetchPageBlocks(_ context.Context, pageID string) ([]ports.NotionBlock, error) {
	f.blockCalls++
	if f.blocksByPage != nil {
		return f.blocksByPage[pageID], nil
	}
	return nil, nil
}
func (f *fakeNotion) GetPage(ctx context.Context, pageID string) (*ports.NotionPageDelta, error) {
	if f.getPageFn != nil {
		return f.getPageFn(ctx, pageID)
	}
	for i := range f.pages {
		if f.pages[i].ID == pageID {
			cp := f.pages[i]
			return &cp, nil
		}
	}
	return nil, nil
}
func (f *fakeNotion) CreatePage(ctx context.Context, dbID string, props, cover, icon map[string]any) (*ports.NotionPageDelta, error) {
	if f.createFn != nil {
		return f.createFn(ctx, dbID, props, cover, icon)
	}
	return &ports.NotionPageDelta{ID: "created-page", LastEditedTime: time.Now().UTC().Format(time.RFC3339Nano), Properties: props}, nil
}
func (f *fakeNotion) UpdatePage(ctx context.Context, pageID string, props, cover, icon map[string]any) (*ports.NotionPageDelta, error) {
	f.lastUpdateBody = props
	if f.updateFn != nil {
		return f.updateFn(ctx, pageID, props, cover, icon)
	}
	return &ports.NotionPageDelta{ID: pageID, LastEditedTime: time.Now().UTC().Format(time.RFC3339Nano), Properties: props}, nil
}

type fakeEventRecorder struct {
	events []string
}

func (r *fakeEventRecorder) Publish(event string, _ any) {
	r.events = append(r.events, event)
}

type fakeTmdb struct{}

func (fakeTmdb) SearchMovie(context.Context, string, *int) (*ports.TmdbMovieMatch, error) {
	return &ports.TmdbMovieMatch{
		ID: 438631, Title: "Dune", Overview: "Arrakis",
		PosterPath: "https://image.tmdb.org/t/p/w500/x.jpg",
		Genres:     []string{"Ciencia ficción"},
	}, nil
}
func (fakeTmdb) GetMovieDetails(context.Context, int, string) (*ports.TmdbMovieMatch, error) {
	return nil, nil
}

func TestSync_AuthoritativePullBlocksAndAliases(t *testing.T) {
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
				Icon:           map[string]any{"type": "external", "external": map[string]any{"url": "https://cdn.example.com/hk-icon.png"}},
				Properties: map[string]any{
					"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Hollow Knight"}}},
					"Tiempo jugado": map[string]any{"number": 42.5},
					"Estado":        map[string]any{"status": map[string]any{"name": "Jugado"}},
					"Valoración":    map[string]any{"select": map[string]any{"name": "★★★★½"}},
					"Género":        map[string]any{"rollup": map[string]any{"array": []any{map[string]any{"select": map[string]any{"name": "Metroidvania"}}}}},
					"Enlace":        map[string]any{"formula": map[string]any{"type": "string", "string": "https://example.com/hk"}},
					"Culminado":     map[string]any{"date": map[string]any{"start": "2026-01-01", "end": "2026-01-10"}},
				},
			},
		},
		blocksByPage: map[string][]ports.NotionBlock{
			"np-1": {
				{ID: "b1", Type: "paragraph", Text: "Gran exploración"},
				{ID: "b2", Type: "quote", Text: "Final inolvidable"},
			},
		},
	}
	ns := NewNotionSyncService(fn, games, movies, nil, "db-g", "db-m")
	coord := NewCoordinator(ns, NewSteamPushService(nil, fn, nil, nil, nil, games, nil, "", ""), NewMovieMetadataService(fn, nil, nil, movies, nil, ""))
	mux := http.NewServeMux()
	NewHandler(coord, nil).RegisterRoutes(mux)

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
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil || !resp.Success || resp.Data.Games.Created != 1 || resp.Data.Games.BlocksRead != 2 {
		t.Fatalf("unexpected sync response: %+v (err=%v)", resp, err)
	}
	g, _ := games.FindByNotionPageID(ctx, "np-1")
	if g == nil || g.Status != "Jugado" || g.Rating == nil || *g.Rating != 4.5 {
		t.Fatalf("unexpected game stored: %+v", g)
	}
	if g.Summary == nil || *g.Summary != "Gran exploración\nFinal inolvidable" || g.Genres != `["Metroidvania"]` {
		t.Fatalf("expected blocks review and rollup genre, got summary=%v genres=%s", g.Summary, g.Genres)
	}
	if g.CompletionDate == nil || *g.CompletionDate != "2026-01-10" || g.Link == nil || *g.Link != "https://example.com/hk" || g.CoverURL == nil || *g.CoverURL != "https://cdn.example.com/hk-icon.png" {
		t.Fatalf("expected preferEnd date, formula link and page.icon fallback, got %+v", g)
	}

	// Notion es SSoT autoritativa: Jugado -> Por Jugar, baja horas y limpia null/[]/bloques.
	fn.pages[0].LastEditedTime = time.Now().UTC().Add(time.Minute).Format(time.RFC3339Nano)
	fn.pages[0].Properties["Estado"] = map[string]any{"status": map[string]any{"name": "Por Jugar"}}
	fn.pages[0].Properties["Tiempo jugado"] = map[string]any{"number": 10.0}
	delete(fn.pages[0].Properties, "Valoración")
	delete(fn.pages[0].Properties, "Género")
	delete(fn.pages[0].Properties, "Culminado")
	fn.blocksByPage["np-1"] = nil
	if _, err := coord.SyncGames(ctx, true); err != nil {
		t.Fatal(err)
	}
	g, _ = games.FindByNotionPageID(ctx, "np-1")
	if g == nil || g.Status != "Por Jugar" || g.PlaytimeForever != 10.0 || g.Rating != nil || g.Genres != "[]" || g.Summary != nil || g.CompletionDate != nil {
		t.Fatalf("expected authoritative clear/revert from Notion, got %+v", g)
	}

	// Tombstone borra la fila local e incrementa Deleted.
	fn.pages[0].Archived = true
	delStats, err := coord.SyncGames(ctx, true)
	if err != nil || delStats.Deleted != 1 {
		t.Fatalf("expected tombstone deleted=1, got %+v err=%v", delStats, err)
	}
	if rem, _ := games.FindByNotionPageID(ctx, "np-1"); rem != nil {
		t.Fatalf("expected row deleted, got %+v", rem)
	}

	// Películas: Vista -> Por Ver obedece a Notion y separa Sinopsis de Mi Resumen.
	mvNotion := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID:             "mv-auth",
			LastEditedTime: now,
			Properties: map[string]any{
				"Título":     map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Arrival (2016)"}}},
				"Estado":     map[string]any{"status": map[string]any{"name": "Vista"}},
				"Sinopsis":   map[string]any{"rich_text": []any{map[string]any{"plain_text": "Lingüista contacta alienígenas"}}},
				"Mi Resumen": map[string]any{"rich_text": []any{map[string]any{"plain_text": "Me voló la cabeza"}}},
				"Fecha":      map[string]any{"date": map[string]any{"start": "2026-02-01", "end": "2026-02-02"}},
			},
		}},
	}
	mvSvc := NewNotionSyncService(mvNotion, games, movies, nil, "", "db-m")
	if _, err := mvSvc.SyncMovies(ctx, true); err != nil {
		t.Fatal(err)
	}
	mv, _ := movies.FindByNotionPageID(ctx, "mv-auth")
	if mv == nil || mv.Status != "Vista" || mv.Title != "Arrival" || mv.CleanTitle != "arrival 2016" {
		t.Fatalf("unexpected movie synced: %+v", mv)
	}
	if mv.Overview == nil || *mv.Overview != "Lingüista contacta alienígenas" || mv.Summary == nil || *mv.Summary != "Me voló la cabeza" || mv.CompletionDate == nil || *mv.CompletionDate != "2026-02-02" {
		t.Fatalf("expected synopsis/review separation and preferEnd date, got %+v", mv)
	}
	mvNotion.pages[0].LastEditedTime = time.Now().UTC().Add(time.Minute).Format(time.RFC3339Nano)
	mvNotion.pages[0].Properties["Estado"] = map[string]any{"status": map[string]any{"name": "Por Ver"}}
	if _, err := mvSvc.SyncMovies(ctx, true); err != nil {
		t.Fatal(err)
	}
	mv, _ = movies.FindByNotionPageID(ctx, "mv-auth")
	if mv == nil || mv.Status != "Por Ver" {
		t.Fatalf("expected Vista -> Por Ver to follow Notion, got %+v", mv)
	}

	// Notion sin configurar responde skipped: true.
	unconfMux := http.NewServeMux()
	NewHandler(NewCoordinator(NewNotionSyncService(nil, games, movies, nil, "", ""), nil, nil), nil).RegisterRoutes(unconfMux)
	rec = httptest.NewRecorder()
	unconfMux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/sync/notion", nil))
	var skipResp struct {
		Success bool `json:"success"`
		Skipped bool `json:"skipped"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &skipResp); err != nil || !skipResp.Success || !skipResp.Skipped {
		t.Fatalf("expected skipped response, got %s (err=%v)", rec.Body.String(), err)
	}
}
