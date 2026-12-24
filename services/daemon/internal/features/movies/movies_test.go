package movies

import (
	"bytes"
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

type fakeMovieEnricher struct{}

func (fakeMovieEnricher) GetEnrichment(context.Context, string, string) (*domain.AiEnrichmentResult, error) {
	return nil, nil
}
func (fakeMovieEnricher) EnrichMovie(_ context.Context, id string, _ enrich.EnrichOptions) (*enrich.EnrichedMovieOutcome, error) {
	return nil, enrich.ErrNotFound
}

func TestMovies_BoundaryHappyAndEdge(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "movies.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	repo := sqlite.NewMovieRepo(db)
	year := 2023
	genres := `["Drama","Historia"]`
	_, err = repo.Upsert(ctx, ports.MovieUpsert{
		NotionPageID: "mv-1", Title: "Oppenheimer", Year: &year, Genres: &genres, Status: "Vista",
	})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	NewHandler(repo, sqlite.NewAiEnrichmentRepo(db), nil, fakeMovieEnricher{}, nil).RegisterRoutes(mux)

	// 1. Boundary: legacy enrich without movieId -> 400
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/movies/enrich", bytes.NewBufferString(`{}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}

	// 2. Happy path: list filtered by year and all=true
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/movies?year=2023&all=true", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var resp struct {
		Success    bool              `json:"success"`
		Data       []domain.MovieDTO `json:"data"`
		Pagination map[string]int    `json:"pagination"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil || !resp.Success || len(resp.Data) != 1 || resp.Pagination["limit"] != 1 || resp.Pagination["offset"] != 0 {
		t.Fatalf("unexpected movies response: %+v (err=%v)", resp, err)
	}

	// 3. Edge: not found enrichment -> 404
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/movies/oppenheimer/enrichment", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec.Code)
	}
}
