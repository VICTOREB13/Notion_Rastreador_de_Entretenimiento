package settings

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/config"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type fakeProvider struct{ ok bool }

func (f fakeProvider) ID() string                                          { return "gemini" }
func (f fakeProvider) DefaultModel() string                                { return "gemini-2.5-flash" }
func (f fakeProvider) TestConnection(context.Context, string, string) bool { return f.ok }
func (f fakeProvider) GenerateEnrichment(context.Context, ports.AiPromptPayload, string, string, float64) (*domain.AiEnrichmentResult, error) {
	return nil, nil
}

func TestSettings_NeverLeaksKeysAndValidatesPut(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "settings.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	repo := sqlite.NewAiSettingsRepo(db, "gemini-2.5-flash")
	cfg := config.Config{GeminiAPIKey: "AIza-SECRET-ENV", GeminiDefaultModel: "gemini-2.5-flash"}
	mux := http.NewServeMux()
	NewHandler(cfg, repo, fakeProvider{ok: true}, time.Now()).RegisterRoutes(mux)

	// 1. Boundary: invalid temperature
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/settings/ai", bytes.NewBufferString(`{"temperature":5}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}

	// 2. Happy path: update and verify GET /api/settings/ai never leaks secret
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/settings/ai", bytes.NewBufferString(`{"selectedModel":"gemini 2.5 pro","geminiApiKey":"AIza-SECRET-DB"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/settings/ai", nil))
	if strings.Contains(rec.Body.String(), "AIza-SECRET") {
		t.Fatalf("secret leaked in /api/settings/ai: %s", rec.Body.String())
	}
	var resp struct {
		Data struct {
			SelectedModel    string `json:"selectedModel"`
			GeminiConfigured bool   `json:"geminiConfigured"`
		} `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if resp.Data.SelectedModel != "gemini-2.5-pro" || !resp.Data.GeminiConfigured {
		t.Fatalf("unexpected settings: %+v", resp.Data)
	}

	// 3. Test connection
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/settings/ai/test", bytes.NewBufferString(`{}`)))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"connected":true`) {
		t.Fatalf("unexpected test result: %d %s", rec.Code, rec.Body.String())
	}
}
