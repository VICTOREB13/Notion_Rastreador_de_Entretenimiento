package notion

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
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

func TestNotionClient_FetchPageBlocksPaginatedAndTypes(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Query().Get("start_cursor") == "" {
			_, _ = w.Write([]byte(`{
				"results":[
					{"id":"b1","type":"heading_2","heading_2":{"rich_text":[{"plain_text":"Opinión"}]}},
					{"id":"b2","type":"paragraph","paragraph":{"rich_text":[{"plain_text":"Obra maestra"}]}},
					{"id":"b3","type":"image","image":{}},
					{"id":"b4","type":"quote","quote":{"rich_text":[{"plain_text":"Inolvidable"}]}}
				],
				"has_more":true,
				"next_cursor":"c2"
			}`))
			return
		}
		_, _ = w.Write([]byte(`{
			"results":[
				{"id":"b5","type":"callout","callout":{"rich_text":[{"plain_text":"Recomendado"}]}},
				{"id":"b6","type":"bulleted_list_item","bulleted_list_item":{"rich_text":[{"plain_text":"Gran combate"}]}},
				{"id":"b7","type":"numbered_list_item","numbered_list_item":{"rich_text":[{"plain_text":"Música top"}]}}
			],
			"has_more":false
		}`))
	}))
	defer srv.Close()

	c := NewClient("secret_test", srv.Client()).WithBaseURL(srv.URL)
	blocks, err := c.FetchPageBlocks(context.Background(), "page-123")
	if err != nil {
		t.Fatalf("FetchPageBlocks failed: %v", err)
	}
	want := []string{"Opinión", "Obra maestra", "Inolvidable", "Recomendado", "Gran combate", "Música top"}
	if len(blocks) != len(want) {
		t.Fatalf("expected %d blocks, got %d: %+v", len(want), len(blocks), blocks)
	}
	for i, text := range want {
		if blocks[i].Text != text {
			t.Errorf("block[%d] = %q, want %q", i, blocks[i].Text, text)
		}
	}
}

func TestNotionClient_ResolvePageToDatabaseStrict(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case strings.HasSuffix(r.URL.Path, "/databases/container-page/query"):
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"message":"container-page is a page, not a database"}`))
		case strings.HasSuffix(r.URL.Path, "/blocks/container-page/children"):
			_, _ = w.Write([]byte(`{
				"results":[
					{"id":"db-games","type":"child_database","child_database":{"title":"Videojuegos"}},
					{"id":"db-movies","type":"child_database","child_database":{"title":"Películas"}}
				],
				"has_more":false
			}`))
		case strings.HasSuffix(r.URL.Path, "/databases/db-movies/query"):
			_, _ = w.Write([]byte(`{"results":[{"id":"mv-1","last_edited_time":"2026-12-24T10:00:00.000Z","properties":{}}],"has_more":false}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	c := NewClient("secret_test", srv.Client()).WithBaseURL(srv.URL)
	if _, err := c.FetchAllPages(context.Background(), "container-page"); err == nil || !strings.Contains(err.Error(), "2 bases de datos hijas") {
		t.Fatalf("expected descriptive ambiguity error, got %v", err)
	}
	c.WithDatabaseHint("container-page", "peliculas")
	pages, err := c.FetchAllPages(context.Background(), "container-page")
	if err != nil || len(pages) != 1 || pages[0].ID != "mv-1" {
		t.Fatalf("expected hint-matched db-movies result, got pages=%+v err=%v", pages, err)
	}
}
