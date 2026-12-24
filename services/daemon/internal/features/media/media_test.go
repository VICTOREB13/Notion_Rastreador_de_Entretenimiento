package media

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	mediaadapter "github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/media"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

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

	// 1. Boundary: invalid entity -> 400
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/books/123", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}

	// 2. Happy path: fetches remote once and serves cached bytes with nosniff
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/games/"+g.ID, nil))
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), png) || hits != 1 {
		t.Fatalf("unexpected first fetch: code=%d hits=%d", rec.Code, hits)
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("missing X-Content-Type-Options: nosniff header")
	}

	// 3. Edge: second request hits disk cache without calling upstream again
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/media/notion/games/hades", nil))
	if rec.Code != http.StatusOK || hits != 1 {
		t.Fatalf("expected disk cache hit: code=%d hits=%d", rec.Code, hits)
	}
}
