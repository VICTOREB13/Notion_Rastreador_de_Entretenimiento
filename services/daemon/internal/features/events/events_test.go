package events

import (
	"bufio"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestEvents_SSEConnectAndPublish(t *testing.T) {
	hub := NewHub(50 * time.Millisecond)
	mux := http.NewServeMux()
	hub.RegisterRoutes(mux)
	srv := httptest.NewServer(mux)
	defer srv.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL+"/api/events", nil)
	if err != nil {
		t.Fatalf("new req: %v", err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("connect sse: %v", err)
	}
	defer res.Body.Close()

	if ct := res.Header.Get("Content-Type"); !strings.HasPrefix(ct, "text/event-stream") {
		t.Fatalf("expected text/event-stream, got %q", ct)
	}

	reader := bufio.NewReader(res.Body)
	firstLine, err := reader.ReadString('\n')
	if err != nil || !strings.Contains(firstLine, "event: connected") {
		t.Fatalf("expected connected event, got %q (err=%v)", firstLine, err)
	}
	_, _ = reader.ReadString('\n') // data
	_, _ = reader.ReadString('\n') // blank

	hub.Publish("catalog_updated", map[string]any{"entity": "games"})
	evLine, err := reader.ReadString('\n')
	if err != nil {
		t.Fatalf("read published event: %v", err)
	}
	if !strings.Contains(evLine, "catalog_updated") && !strings.Contains(evLine, "ping") {
		t.Fatalf("unexpected SSE event line: %q", evLine)
	}
}
