package sync

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/notion"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type errBlocksNotion struct {
	*fakeNotion
	err error
}

func (e *errBlocksNotion) FetchPageBlocks(context.Context, string) ([]ports.NotionBlock, error) {
	e.blockCalls++
	return nil, e.err
}

func TestSync_PreservesBlockReviewsOnIncrementalAndBlockError(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	db, err := sqlite.Open("file:" + filepath.Join(tmp, "reviews.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)
	editAt := time.Date(2026, 12, 24, 12, 0, 0, 0, time.UTC)

	// Juego inicial con reseña proveniente de blocks.children.
	fn := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID: "g-rev", LastEditedTime: editAt.Format(time.RFC3339Nano),
			Properties: map[string]any{
				"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Signalis"}}},
				"Estado":        map[string]any{"status": map[string]any{"name": "Jugado"}},
				"Horas Jugadas": map[string]any{"number": 9.0},
			},
		}},
		blocksByPage: map[string][]ports.NotionBlock{
			"g-rev": {{ID: "b1", Type: "paragraph", Text: "Survival horror inolvidable"}},
		},
	}
	ns := NewNotionSyncService(fn, games, movies, nil, "db-g", "db-m")
	if _, err := ns.SyncGames(ctx, true); err != nil {
		t.Fatal(err)
	}
	// Simular sync incremental dentro de la ventana <60s (sin editedChanged ni forceFullSync): NO debe borrar reseña.
	syncWithin60 := editAt.Add(30 * time.Second)
	_, _ = games.Upsert(ctx, ports.GameUpsert{NotionPageID: "g-rev", Title: "Signalis", LastSyncAt: &syncWithin60})
	prevCalls := fn.blockCalls
	if _, err := ns.SyncGames(ctx, false); err != nil {
		t.Fatal(err)
	}
	if fn.blockCalls != prevCalls {
		t.Fatalf("expected blocks not re-fetched on unchanged incremental sync")
	}
	g, _ := games.FindByNotionPageID(ctx, "g-rev")
	if g == nil || g.Summary == nil || *g.Summary != "Survival horror inolvidable" || g.UserNotes == nil || *g.UserNotes != "Survival horror inolvidable" {
		t.Fatalf("incremental sync wiped block review: %+v", g)
	}

	// Error transitorio en FetchPageBlocks debe incrementar Errors y preservar reseña existente.
	errNS := NewNotionSyncService(&errBlocksNotion{fakeNotion: fn, err: errors.New("503 blocks")}, games, movies, nil, "db-g", "db-m")
	st, err := errNS.SyncGames(ctx, true)
	if err != nil || st.Errors != 1 {
		t.Fatalf("expected stats.Errors=1 on FetchPageBlocks error, got %+v err=%v", st, err)
	}
	g, _ = games.FindByNotionPageID(ctx, "g-rev")
	if g == nil || g.Summary == nil || *g.Summary != "Survival horror inolvidable" {
		t.Fatalf("FetchPageBlocks error wiped existing review: %+v", g)
	}

	// Igual para películas.
	mvFn := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID: "m-rev", LastEditedTime: editAt.Format(time.RFC3339Nano),
			Properties: map[string]any{
				"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Parasite (2019)"}}},
				"Estado": map[string]any{"status": map[string]any{"name": "Vista"}},
			},
		}},
		blocksByPage: map[string][]ports.NotionBlock{
			"m-rev": {{ID: "mb1", Type: "paragraph", Text: "Guion afilado"}},
		},
	}
	mvNS := NewNotionSyncService(mvFn, games, movies, nil, "", "db-m")
	if _, err := mvNS.SyncMovies(ctx, true); err != nil {
		t.Fatal(err)
	}
	errMvNS := NewNotionSyncService(&errBlocksNotion{fakeNotion: mvFn, err: errors.New("502")}, games, movies, nil, "", "db-m")
	mst, err := errMvNS.SyncMovies(ctx, true)
	if err != nil || mst.Errors != 1 {
		t.Fatalf("expected movie stats.Errors=1 on FetchPageBlocks error, got %+v err=%v", mst, err)
	}
	mv, _ := movies.FindByNotionPageID(ctx, "m-rev")
	if mv == nil || mv.Summary == nil || *mv.Summary != "Guion afilado" {
		t.Fatalf("FetchPageBlocks error wiped movie review: %+v", mv)
	}
}

func TestSync_PushedEditedAtSteamNoDowngradeAndNoDuplicateCreate(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "pushreg.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)
	appID := 888
	pushedAt := time.Date(2026, 12, 24, 15, 0, 0, 0, time.UTC)

	// 1. Push Steam -> Notion NO baja 100h manual en Notion a 10h.
	upd := buildUpdatePayload(ctx, ports.NotionPageDelta{
		ID: "pg-manual",
		Properties: map[string]any{
			"Horas Jugadas": map[string]any{"number": 100.0},
			"Steam ID":      map[string]any{"number": float64(appID)},
			"Estado":        map[string]any{"status": map[string]any{"name": "Jugado"}},
		},
	}, ports.SteamOwnedGame{AppID: appID, Name: "Manual"}, 10.0, "Jugado", nil, nil, nil)
	if _, hasHours := upd.props["Horas Jugadas"]; hasHours || upd.notionHours != 100.0 {
		t.Fatalf("push must not lower manual 100h in Notion, got upd=%+v", upd)
	}

	// 2. pushedEditedAt: omite réplica 14:00 (< 15:00), aplica edición 15:01 (>= 15:00).
	_, err = games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "pg-push", Title: "Balatro", SteamAppID: &appID,
		PlaytimeForever: 10, HasPlaytime: true, PlaytimeNotion: 5, HasPlaytimeNotion: true, Status: "Jugando",
		PendingPush: boolPtr(true),
	})
	if err != nil {
		t.Fatal(err)
	}
	fn := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID: "pg-push", LastEditedTime: pushedAt.Add(-time.Hour).Format(time.RFC3339Nano),
			Properties: map[string]any{
				"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Balatro"}}},
				"Horas Jugadas": map[string]any{"number": 5.0},
				"Steam ID":      map[string]any{"number": float64(appID)},
				"Estado":        map[string]any{"status": map[string]any{"name": "Jugando"}},
			},
		}},
		updateFn: func(_ context.Context, pageID string, props, _, _ map[string]any) (*ports.NotionPageDelta, error) {
			return &ports.NotionPageDelta{ID: pageID, LastEditedTime: pushedAt.Format(time.RFC3339Nano), Properties: props}, nil
		},
	}
	coord := NewCoordinator(NewNotionSyncService(fn, games, movies, nil, "db-g", ""), NewSteamPushService(nil, fn, nil, nil, nil, games, nil, "", "db-g"), nil)
	if _, err := coord.SyncGames(ctx, false); err != nil {
		t.Fatal(err)
	}
	g, _ := games.FindByNotionPageID(ctx, "pg-push")
	if g == nil || g.PlaytimeNotion != 10 || g.PendingPush {
		t.Fatalf("expected stale replica 14:00 skipped while keeping pushed 10h, got %+v", g)
	}
	// Ahora una edición más nueva (15:01) en Notion SÍ debe aplicarse.
	fn.pages[0].LastEditedTime = pushedAt.Add(time.Minute).Format(time.RFC3339Nano)
	fn.pages[0].Properties["Horas Jugadas"] = map[string]any{"number": 8.0}
	if _, err := coord.SyncGames(ctx, false); err != nil {
		t.Fatal(err)
	}
	g, _ = games.FindByNotionPageID(ctx, "pg-push")
	if g == nil || g.PlaytimeForever != 8 {
		t.Fatalf("expected newer Notion edit (15:01) applied, got %+v", g)
	}

	// 3. steam-auto-* encuentra página existente en Notion y NO llama CreatePage.
	var createCalls atomic.Int32
	autoID := 999
	autoGame, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "steam-auto-999", Title: "Hades II", SteamAppID: &autoID,
		PlaytimeForever: 4.0, HasPlaytime: true, Status: "Jugando",
	})
	if err != nil {
		t.Fatal(err)
	}
	fn.pages = append(fn.pages, ports.NotionPageDelta{
		ID: "existing-hades2", LastEditedTime: pushedAt.Format(time.RFC3339Nano),
		Properties: map[string]any{
			"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Hades II"}}},
			"Horas Jugadas": map[string]any{"number": 2.0},
			"Steam ID":      map[string]any{"number": float64(autoID)},
			"Estado":        map[string]any{"status": map[string]any{"name": "Jugando"}},
		},
	})
	fn.createFn = func(context.Context, string, map[string]any, map[string]any, map[string]any) (*ports.NotionPageDelta, error) {
		createCalls.Add(1)
		return nil, errors.New("should not create duplicate")
	}
	if ok, err := coord.SyncSingleGameToNotion(ctx, autoGame.ID); err != nil || !ok || createCalls.Load() != 0 {
		t.Fatalf("expected steam-auto to match existing page without CreatePage, ok=%v creates=%d err=%v", ok, createCalls.Load(), err)
	}

	// 4. Semáforo cancela espera cuando ctx se cancela.
	release, err := coord.acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	cctx, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := coord.SyncGames(cctx, false); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled while semaphore held, got %v", err)
	}
	release()

	// 5. Error HTTP 500 real en notion.Client propaga a pendingPush=true.
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(`{"message":"internal error"}`))
	}))
	defer srv.Close()
	nc := notion.NewClient("secret_test", srv.Client()).WithBaseURL(srv.URL).WithSleep(func(context.Context, time.Duration) error { return nil })
	sp500 := NewSteamPushService(nil, nc, nil, nil, nil, games, nil, "", "db-g")
	realG, _ := games.FindByNotionPageID(ctx, "pg-push")
	if _, err := sp500.SyncGameToNotion(ctx, realG.ID); err == nil {
		t.Fatal("expected HTTP 500 error propagated")
	}
	after500, _ := games.FindByID(ctx, realG.ID)
	if after500 == nil || !after500.PendingPush {
		t.Fatalf("expected pendingPush=true on HTTP 500, got %+v", after500)
	}

	// 6. steam_index rechaza match por título si Steam ID difiere y truncateRunes mantiene UTF-8 válido.
	idx := indexNotionPages([]ports.NotionPageDelta{{
		ID: "p-conflict",
		Properties: map[string]any{
			"Título":   map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Prey"}}},
			"Steam ID": map[string]any{"number": float64(480490)},
		},
	}})
	if m := idx.match(3970, "prey", ""); m != nil {
		t.Fatalf("expected title match rejected on conflicting Steam ID, got %+v", m)
	}
	spanish := string([]rune("áéíóú")) + "x"
	if tr := truncateRunes(spanish, 3); !utf8.ValidString(tr) || tr != "áéí" {
		t.Fatalf("truncateRunes broke UTF-8: %q", tr)
	}
}

func boolPtr(b bool) *bool { return &b }
