package httpx

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestReadinessGateAndRecover(t *testing.T) {
	gate := NewReadinessGate(func(context.Context) bool { return true })
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", gate.Healthz)
	mux.HandleFunc("GET /api/ping", func(w http.ResponseWriter, r *http.Request) {
		WriteSuccess(w, http.StatusOK, "pong")
	})
	mux.HandleFunc("GET /api/panic", func(w http.ResponseWriter, r *http.Request) {
		panic("raw db secret leak")
	})
	handler := Chain(mux, Recover(nil), CORS, gate.RequireReady)

	// 1. Not ready -> 503 waiting_for_db
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "waiting_for_db") {
		t.Fatalf("expected 503 waiting_for_db on /healthz, got %d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/ping", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 on /api/ping, got %d", rec.Code)
	}

	// 2. Ready -> 200 ok
	gate.SetReady(true)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"dbReady":true`) {
		t.Fatalf("expected 200 ok on /healthz, got %d %s", rec.Code, rec.Body.String())
	}

	// 3. Panic does not leak raw error/stack
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/panic", nil))
	if rec.Code != http.StatusInternalServerError || strings.Contains(rec.Body.String(), "secret") {
		t.Fatalf("expected clean 500 without panic leak, got %d %s", rec.Code, rec.Body.String())
	}
}
