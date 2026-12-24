package ai

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func TestGeminiClient_RESTAndFenceParsing(t *testing.T) {
	var gotKeyHeader string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotKeyHeader = r.Header.Get("x-goog-api-key")
		if r.URL.Query().Get("key") != "" {
			t.Errorf("API key must not be sent in URL query string")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"` + "```json\\n{\\\"vibeTags\\\":[\\\"Tenso\\\"],\\\"personalizedPitch\\\":\\\"Ritmo preciso.\\\",\\\"thematicTropes\\\":[\\\"Loop\\\"],\\\"completionEstimateWeeks\\\":2}\\n```" + `"}]}}]}`))
	}))
	defer srv.Close()

	client := NewGeminiClient("test-key", "gemini-2.5-flash", srv.Client()).WithBaseURL(srv.URL)
	res, err := client.GenerateEnrichment(context.Background(), ports.AiPromptPayload{
		Title: "Returnal", Type: "GAME", Genres: []string{"Roguelike"},
	}, "", "", 0.35)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if gotKeyHeader != "test-key" {
		t.Fatalf("expected x-goog-api-key=test-key, got %q", gotKeyHeader)
	}
	if len(res.VibeTags) != 1 || res.VibeTags[0] != "Tenso" || res.CompletionEstimateWeeks == nil || *res.CompletionEstimateWeeks != 2 {
		t.Fatalf("unexpected enrichment parsed: %+v", res)
	}
	if !client.TestConnection(context.Background(), "", "") {
		t.Fatal("expected TestConnection=true")
	}
}
