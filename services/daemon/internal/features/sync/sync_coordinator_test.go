package sync

import (
	"context"
	"errors"
	"path/filepath"
	gosync "sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func TestSyncCoordinator_SerializesNotionFirstAndPendingPush(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "coord.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)

	appID := 777
	g, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "np-sync", Title: "Balatro", SteamAppID: &appID,
		PlaytimeForever: 10, HasPlaytime: true, PlaytimeNotion: 5, HasPlaytimeNotion: true, Status: "Jugando",
	})
	if err != nil {
		t.Fatal(err)
	}

	var inFlight, maxInFlight atomic.Int32
	entered := make(chan struct{}, 2)
	release := make(chan struct{})
	realEdited := time.Date(2026, 12, 24, 15, 0, 0, 0, time.UTC)

	failUpdate := atomic.Bool{}
	failUpdate.Store(true)
	fn := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID: "np-sync", LastEditedTime: realEdited.Add(-time.Hour).Format(time.RFC3339Nano),
			Properties: map[string]any{
				"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Balatro"}}},
				"Horas Jugadas": map[string]any{"number": 5.0},
				"Estado":        map[string]any{"status": map[string]any{"name": "Jugando"}},
				"Steam ID":      map[string]any{"number": float64(appID)},
			},
		}},
		updateFn: func(_ context.Context, pageID string, props, _, _ map[string]any) (*ports.NotionPageDelta, error) {
			cur := inFlight.Add(1)
			for {
				prev := maxInFlight.Load()
				if cur <= prev || maxInFlight.CompareAndSwap(prev, cur) {
					break
				}
			}
			defer inFlight.Add(-1)
			select {
			case entered <- struct{}{}:
			default:
			}
			<-release
			if failUpdate.Load() {
				return nil, errors.New("notion offline 503")
			}
			return &ports.NotionPageDelta{ID: pageID, LastEditedTime: realEdited.Format(time.RFC3339Nano), Properties: props}, nil
		},
	}
	ns := NewNotionSyncService(fn, games, movies, nil, "db-g", "")
	sp := NewSteamPushService(nil, fn, nil, nil, nil, games, nil, "", "db-g")
	coord := NewCoordinator(ns, sp, nil)

	// 1. Si Notion falla, guarda pendingPush=true y un pull no pisa las horas locales.
	var wg gosync.WaitGroup
	secondQueued := make(chan struct{})
	wg.Add(2)
	go func() {
		defer wg.Done()
		_, _ = coord.SyncSingleGameToNotion(ctx, g.ID)
	}()
	<-entered
	go func() {
		defer wg.Done()
		close(secondQueued)
		_, _ = coord.SyncGames(ctx, true)
	}()
	<-secondQueued
	// Garantizar contención real sobre el semáforo mientras la primera operación sigue retenida.
	if len(coord.sem) != 1 {
		t.Fatalf("expected coordinator semaphore occupied (len=1), got %d", len(coord.sem))
	}
	close(release)
	wg.Wait()

	if maxInFlight.Load() != 1 {
		t.Fatalf("expected SyncCoordinator mutex to serialize calls (max=1), got %d", maxInFlight.Load())
	}
	afterFail, _ := games.FindByID(ctx, g.ID)
	if afterFail == nil || !afterFail.PendingPush || afterFail.PlaytimeForever != 10 {
		t.Fatalf("expected pendingPush=true and local 10h preserved after Notion failure, got %+v", afterFail)
	}

	// 2. Cuando Notion vuelve, el siguiente SyncGames (incremental) reintenta el push primero y omite réplica vieja (14:00 < 15:00).
	failUpdate.Store(false)
	if _, err := coord.SyncGames(ctx, false); err != nil {
		t.Fatal(err)
	}
	afterOK, _ := games.FindByID(ctx, g.ID)
	if afterOK == nil || afterOK.PendingPush || afterOK.PlaytimeNotion != 10 || afterOK.LastSyncAt == nil || !afterOK.LastSyncAt.Equal(realEdited) {
		t.Fatalf("expected pendingPush cleared and real Notion last_edited_time stored, got %+v", afterOK)
	}
}

func TestSync_ItemResilience60sBoundaryAndCleanSSE(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "resilience.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)
	events := &fakeEventRecorder{}

	// 1. Fallo 400 en 1 película durante EnrichMovies no aborta las demás.
	now := time.Now().UTC().Format(time.RFC3339Nano)
	mvNotion := &fakeNotion{
		pages: []ports.NotionPageDelta{
			{ID: "bad-400", LastEditedTime: now, Properties: map[string]any{"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Bad Movie"}}}}},
			{ID: "good-ok", LastEditedTime: now, Properties: map[string]any{"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Good Movie"}}}}},
		},
		updateFn: func(_ context.Context, pageID string, props, _, _ map[string]any) (*ports.NotionPageDelta, error) {
			if pageID == "bad-400" {
				return nil, errors.New("notion updatePage error (400): bad property")
			}
			return &ports.NotionPageDelta{ID: pageID, LastEditedTime: now, Properties: props}, nil
		},
	}
	mm := NewMovieMetadataService(mvNotion, fakeTmdb{}, nil, movies, events, "db-m")
	es, err := mm.EnrichMovies(ctx)
	if err != nil || es.Errors != 1 || es.MoviesEnriched != 1 {
		t.Fatalf("expected 1 error and 1 enriched without aborting batch, got %+v err=%v", es, err)
	}

	// 2. Frontera exacta 60s y cero eventos SSE cuando no hay cambios.
	editAt := time.Date(2026, 12, 24, 12, 0, 0, 0, time.UTC)
	if !isWithin60s(editAt, editAt.Add(59999*time.Millisecond)) {
		t.Fatal("expected 59.999s to be strictly < 60s")
	}
	if isWithin60s(editAt, editAt.Add(60*time.Second)) {
		t.Fatal("expected exact 60s NOT to be within < 60s boundary")
	}

	events.events = nil
	fn := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID: "g-stable", LastEditedTime: editAt.Format(time.RFC3339Nano),
			Properties: map[string]any{
				"Título":        map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Hades"}}},
				"Horas Jugadas": map[string]any{"number": 30.0},
				"Estado":        map[string]any{"status": map[string]any{"name": "Jugado"}},
			},
		}},
	}
	ns := NewNotionSyncService(fn, games, movies, events, "db-g", "")
	if st, err := ns.SyncGames(ctx, false); err != nil || st.Created != 1 || len(events.events) != 1 {
		t.Fatalf("expected initial create + 1 SSE event, got %+v events=%v err=%v", st, events.events, err)
	}
	// Simular lastSyncAt exacto +60s y cambio en estado: en sync incremental se salta por frontera exacta 60s.
	syncAt60 := editAt.Add(60 * time.Second)
	_, _ = games.Upsert(ctx, ports.GameUpsert{NotionPageID: "g-stable", Title: "Hades", LastSyncAt: &syncAt60})
	fn.pages[0].Properties["Estado"] = map[string]any{"status": map[string]any{"name": "Por Jugar"}}
	events.events = nil
	if st, err := ns.SyncGames(ctx, false); err != nil || st.Updated != 0 || len(events.events) != 0 {
		t.Fatalf("expected exact 60s boundary skip with 0 SSE events, got %+v events=%v err=%v", st, events.events, err)
	}
	// En forceFullSync no se salta y sí aplica cambio.
	if st, err := ns.SyncGames(ctx, true); err != nil || st.Updated != 1 || len(events.events) != 1 {
		t.Fatalf("expected forceFullSync to apply change, got %+v events=%v err=%v", st, events.events, err)
	}
	// Re-sync sin cambios NO emite catalog_updated.
	events.events = nil
	if st, err := ns.SyncGames(ctx, true); err != nil || st.Updated != 0 || len(events.events) != 0 {
		t.Fatalf("expected 0 updates and 0 SSE events when unchanged, got %+v events=%v err=%v", st, events.events, err)
	}
}
