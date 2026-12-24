package enrich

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
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type fakeAI struct{ calls int }

func (f *fakeAI) ID() string           { return "gemini" }
func (f *fakeAI) DefaultModel() string { return "gemini-2.5-flash" }
func (f *fakeAI) TestConnection(context.Context, string, string) bool {
	return true
}
func (f *fakeAI) GenerateEnrichment(_ context.Context, p ports.AiPromptPayload, _, _ string, _ float64) (*domain.AiEnrichmentResult, error) {
	f.calls++
	weeks := 2.5
	return &domain.AiEnrichmentResult{
		VibeTags:                []string{"Nocturno", "Tenso"},
		PersonalizedPitch:       "Análisis de " + p.Title,
		ThematicTropes:          []string{"Supervivencia"},
		CompletionEstimateWeeks: &weeks,
	}, nil
}

func TestEnrichBatch_BoundaryHappyAndEdge(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)
	enrichRepo := sqlite.NewAiEnrichmentRepo(db)
	settings := sqlite.NewAiSettingsRepo(db, "gemini-2.5-flash")
	ai := &fakeAI{}
	svc := NewService(ai, games, movies, enrichRepo, settings, nil, "key", "gemini-2.5-flash")
	mux := http.NewServeMux()
	NewHandler(svc).RegisterRoutes(mux)

	// 1. Boundary: invalid limit (including explicit 0)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrich/batch", bytes.NewBufferString(`{"limit":999}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for limit=999, got %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrich/batch", bytes.NewBufferString(`{"limit":0}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for explicit limit=0, got %d", rec.Code)
	}

	// 2. Happy path balanced ALL
	_, _ = games.Upsert(ctx, ports.GameUpsert{NotionPageID: "g1", Title: "Portal 2"})
	_, _ = movies.Upsert(ctx, ports.MovieUpsert{NotionPageID: "m1", Title: "Dune"})
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrich/batch", bytes.NewBufferString(`{"limit":2,"delayMs":0,"targetType":"ALL"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var resp struct {
		Success bool        `json:"success"`
		Data    BatchResult `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if !resp.Success || resp.Data.Success != 2 || ai.calls != 2 {
		t.Fatalf("unexpected batch result: %+v (calls=%d)", resp, ai.calls)
	}

	// 3. Edge: re-running without force finds 0 pending and saved enrichment includes provider/modelUsed
	en, err := svc.GetEnrichment(ctx, "GAME", (func() string {
		items, _, _ := games.List(ctx, ports.GameFilter{All: true})
		return items[0].ID
	})())
	if err != nil || en == nil || en.Provider != "gemini" || en.ModelUsed != "gemini-2.5-flash" {
		t.Fatalf("expected provider/modelUsed populated, got %+v (err=%v)", en, err)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrich/batch", bytes.NewBufferString(`{"limit":2,"delayMs":0}`)))
	_ = json.Unmarshal(rec.Body.Bytes(), &resp)
	if resp.Data.TotalPending != 0 || ai.calls != 2 {
		t.Fatalf("expected cached skip, got %+v (calls=%d)", resp.Data, ai.calls)
	}
}
