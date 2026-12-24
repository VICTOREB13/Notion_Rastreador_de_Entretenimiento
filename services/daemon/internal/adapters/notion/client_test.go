package notion

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestNotionClient_RetriesTransient429AndPaginates(t *testing.T) {
	var attempts atomic.Int32
	var recordedWaits []time.Duration
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Notion-Version") != "2022-06-28" {
			t.Errorf("missing Notion-Version header")
		}
		if attempts.Add(1) == 1 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"results":[{"id":"p1","last_edited_time":"2026-12-24T10:00:00.000Z","properties":{}}],"has_more":false}`))
	}))
	defer srv.Close()

	c := NewClient("secret_test", srv.Client()).
		WithBaseURL(srv.URL).
		WithSleep(func(_ context.Context, d time.Duration) error {
			recordedWaits = append(recordedWaits, d)
			return nil
		})
	pages, err := c.FetchAllPages(context.Background(), "8a92f0b3c4d5e6f7a8b9c0d1e2f3a4b5")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(pages) != 1 || pages[0].ID != "p1" || attempts.Load() != 2 {
		t.Fatalf("expected 1 page after 2 attempts, got len=%d attempts=%d", len(pages), attempts.Load())
	}
	if len(recordedWaits) != 1 || recordedWaits[0] != time.Second {
		t.Fatalf("expected single 1s Retry-After wait, got %v", recordedWaits)
	}
}
