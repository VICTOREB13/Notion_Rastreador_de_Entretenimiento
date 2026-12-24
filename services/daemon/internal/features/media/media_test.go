package media

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	mediaadapter "github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/media"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type fakeCoverNotion struct {
	calls atomic.Int32
	page  *ports.NotionPageDelta
}

func (f *fakeCoverNotion) FetchModifiedPages(context.Context, string, time.Time) ([]ports.NotionPageDelta, error) {
	return nil, nil
}
func (f *fakeCoverNotion) FetchAllPages(context.Context, string) ([]ports.NotionPageDelta, error) {
	return nil, nil
}
func (f *fakeCoverNotion) FetchPageBlocks(context.Context, string) ([]ports.NotionBlock, error) {
	return nil, nil
}
func (f *fakeCoverNotion) GetPage(context.Context, string) (*ports.NotionPageDelta, error) {
	f.calls.Add(1)
	return f.page, nil
}
func (f *fakeCoverNotion) CreatePage(context.Context, string, map[string]any, map[string]any, map[string]any) (*ports.NotionPageDelta, error) {
	return nil, nil
}
func (f *fakeCoverNotion) UpdatePage(context.Context, string, map[string]any, map[string]any, map[string]any) (*ports.NotionPageDelta, error) {
	return nil, nil
}

func TestMedia_ServeNotionCoverAndCache(t *testing.T) {
	png := []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d}
	hits := 0
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(png)
	}))
	defer upstream.Close()

	ctx := context.Background()
	tmp := t.TempDir()
	db, err := sqlite.Open("file:" + filepath.Join(tmp, "media.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	coverURL := upstream.URL + "/cover.png"
	g, err := games.Upsert(ctx, ports.GameUpsert{NotionPageID: "pg-1", Title: "Hades", CoverURL: &coverURL})
	if err != nil {
		t.Fatal(err)
	}
	cache := mediaadapter.NewLocalCoverCache(filepath.Join(tmp, "covers"), upstream.Client())
	mux := http.NewServeMux()
	NewHandler(games, sqlite.NewMovieRepo(db), nil, cache).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/books/123", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/games/"+g.ID, nil))
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), png) || hits != 1 {
		t.Fatalf("unexpected first fetch: code=%d hits=%d", rec.Code, hits)
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("missing X-Content-Type-Options: nosniff header")
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/games/hades", nil))
	if rec.Code != http.StatusOK || hits != 1 {
		t.Fatalf("expected disk cache hit: code=%d hits=%d", rec.Code, hits)
	}
}

func TestMedia_RefreshesExpiredSignedURLIgnoringLastSyncAt(t *testing.T) {
	png := []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d}
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/expired.png" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(png)
	}))
	defer upstream.Close()

	ctx := context.Background()
	tmp := t.TempDir()
	db, err := sqlite.Open("file:" + filepath.Join(tmp, "media-exp.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	futureSync := time.Now().UTC().Add(24 * time.Hour)
	expiredAt := time.Now().UTC().Add(-2 * time.Hour).Format(time.RFC3339)
	expiredURL := upstream.URL + "/expired.png?X-Amz-Expires=3600"
	g, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "pg-exp", Title: "Celeste",
		CoverURL: &expiredURL, CoverExpiryAt: &expiredAt, LastSyncAt: &futureSync,
	})
	if err != nil {
		t.Fatal(err)
	}
	// DTO debe exponer ruta proxy estable para URL S3 efímera.
	dto := g.ToDTO(nil)
	if dto.CoverURL == nil || *dto.CoverURL != "/api/media/notion/game/"+g.ID {
		t.Fatalf("expected stable proxy cover URL, got %+v", dto.CoverURL)
	}

	freshExp := time.Now().UTC().Add(1 * time.Hour).Format(time.RFC3339)
	freshURL := upstream.URL + "/fresh.png"
	fn := &fakeCoverNotion{
		page: &ports.NotionPageDelta{
			ID:             "pg-exp",
			LastEditedTime: time.Now().UTC().Add(-48 * time.Hour).Format(time.RFC3339),
			Cover:          map[string]any{"type": "file", "file": map[string]any{"url": freshURL, "expiry_time": freshExp}},
		},
	}
	cache := mediaadapter.NewLocalCoverCache(filepath.Join(tmp, "covers"), upstream.Client())
	mux := http.NewServeMux()
	NewHandler(games, sqlite.NewMovieRepo(db), fn, cache).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/game/"+g.ID, nil))
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), png) {
		t.Fatalf("expected 200 refreshed cover, got code=%d body=%s", rec.Code, rec.Body.String())
	}
	if fn.calls.Load() != 1 {
		t.Fatalf("expected 1 GetPage refresh even when lastSyncAt >= last_edited_time, got %d", fn.calls.Load())
	}
	updated, _ := games.FindByID(ctx, g.ID)
	if updated == nil || updated.CoverURL == nil || *updated.CoverURL != freshURL || updated.CoverExpiryAt == nil || *updated.CoverExpiryAt != freshExp || updated.CoverLocalPath == nil {
		t.Fatalf("expected SQLite cover cache metadata updated, got %+v", updated)
	}
}

func TestMedia_StaleIfErrorServesCachedCover(t *testing.T) {
	png := []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d}
	failUpstream := false
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if failUpstream {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(png)
	}))
	defer upstream.Close()

	ctx := context.Background()
	tmp := t.TempDir()
	db, err := sqlite.Open("file:" + filepath.Join(tmp, "media-stale.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	coverURL := upstream.URL + "/stale.png"
	g, err := games.Upsert(ctx, ports.GameUpsert{NotionPageID: "pg-stale", Title: "Tunic", CoverURL: &coverURL})
	if err != nil {
		t.Fatal(err)
	}
	cache := mediaadapter.NewLocalCoverCache(filepath.Join(tmp, "covers"), upstream.Client())
	if _, err := cache.FetchAndStore(ctx, "games", g.ID, coverURL); err != nil {
		t.Fatal(err)
	}
	expiredAt := time.Now().UTC().Add(-2 * time.Hour).Format(time.RFC3339)
	if err := games.UpdateCoverCache(ctx, g.ID, &coverURL, nil, &expiredAt); err != nil {
		t.Fatal(err)
	}
	failUpstream = true
	fn := &fakeCoverNotion{page: nil}
	mux := http.NewServeMux()
	NewHandler(games, sqlite.NewMovieRepo(db), fn, cache).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/game/"+g.ID, nil))
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), png) {
		t.Fatalf("expected stale-if-error 200 with cached bytes, got code=%d body=%s", rec.Code, rec.Body.String())
	}
}
