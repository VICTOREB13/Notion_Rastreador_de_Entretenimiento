package sync

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func TestSync_IdentityRemakesFuzzyAndMovieEnrichNoCorruption(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "identity.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	movies := sqlite.NewMovieRepo(db)
	games := sqlite.NewGameRepo(db)

	// 1. Remakes Dune (1984) vs Dune (2021) NO se fusionan ni se borran.
	now := time.Now().UTC().Format(time.RFC3339Nano)
	fn := &fakeNotion{
		pages: []ports.NotionPageDelta{
			{
				ID: "dune-1984", LastEditedTime: now,
				Properties: map[string]any{
					"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Dune (1984)"}}},
					"Estado": map[string]any{"status": map[string]any{"name": "Vista"}},
				},
			},
			{
				ID: "dune-2021", LastEditedTime: now,
				Properties: map[string]any{
					"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Dune (2021)"}}},
					"Estado": map[string]any{"status": map[string]any{"name": "Por Ver"}},
				},
			},
		},
	}
	ns := NewNotionSyncService(fn, games, movies, nil, "", "db-m")
	st, err := ns.SyncMovies(ctx, true)
	if err != nil || st.Created != 2 {
		t.Fatalf("expected 2 separate remakes created, got %+v err=%v", st, err)
	}
	m1, _ := movies.FindByNotionPageID(ctx, "dune-1984")
	m2, _ := movies.FindByNotionPageID(ctx, "dune-2021")
	if m1 == nil || m2 == nil || m1.ID == m2.ID || m1.CleanTitle != "dune 1984" || m2.CleanTitle != "dune 2021" {
		t.Fatalf("expected distinct remakes, got m1=%+v m2=%+v", m1, m2)
	}

	// 2. Fuzzy matching Steam rechaza Dark Souls II vs Dark Souls III.
	idx := indexNotionPages([]ports.NotionPageDelta{
		{ID: "ds2", Properties: map[string]any{"Título": map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Dark Souls II"}}}}},
	})
	if m := idx.match(374320, "dark souls iii", ""); m != nil {
		t.Fatalf("expected Dark Souls III NOT to match Dark Souls II, got %+v", m)
	}
	if m := idx.match(335300, "dark souls ii scholar of the first sin", ""); m != nil {
		t.Fatalf("expected distinct subtitle not to match wrongly, got %+v", m)
	}
	if m := idx.match(0, "dark souls ii", ""); m == nil || m.ID != "ds2" {
		t.Fatalf("expected exact Dark Souls II match, got %+v", m)
	}

	// 3. enrichMovies no corrompe estado, géneros ni título con (YYYY) de una película existente.
	realEdit := time.Date(2026, 12, 24, 18, 30, 0, 0, time.UTC)
	existingGenres := `["Drama","Épica"]`
	y := 2021
	_, err = movies.Upsert(ctx, ports.MovieUpsert{
		NotionPageID: "mv-keep", Title: "Dune", CleanTitle: "dune 2021",
		Year: &y, Status: "Vista", Genres: &existingGenres,
	})
	if err != nil {
		t.Fatal(err)
	}
	mvNotion := &fakeNotion{
		pages: []ports.NotionPageDelta{{
			ID: "mv-keep", LastEditedTime: now,
			Properties: map[string]any{
				"Título":  map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Dune (2021)"}}},
				"Estado":  map[string]any{"status": map[string]any{"name": "Vista"}},
				"Géneros": map[string]any{"multi_select": []any{map[string]any{"name": "Drama"}, map[string]any{"name": "Épica"}}},
			},
		}},
		updateFn: func(_ context.Context, pageID string, props, cover, _ map[string]any) (*ports.NotionPageDelta, error) {
			if _, hasStatus := props["Estado"]; hasStatus {
				t.Errorf("enrichMovies must not overwrite Estado")
			}
			if _, hasTitle := props["Título"]; hasTitle {
				t.Errorf("enrichMovies must not overwrite Título")
			}
			merged := map[string]any{
				"Título":   map[string]any{"type": "title", "title": []any{map[string]any{"plain_text": "Dune (2021)"}}},
				"Estado":   map[string]any{"status": map[string]any{"name": "Vista"}},
				"Géneros":  map[string]any{"multi_select": []any{map[string]any{"name": "Drama"}, map[string]any{"name": "Épica"}}},
				"Sinopsis": props["Sinopsis"],
				"Portada":  props["Portada"],
			}
			return &ports.NotionPageDelta{ID: pageID, LastEditedTime: realEdit.Format(time.RFC3339Nano), Properties: merged, Cover: cover}, nil
		},
	}
	mm := NewMovieMetadataService(mvNotion, fakeTmdb{}, nil, movies, nil, "db-m")
	if _, err := mm.EnrichMovies(ctx); err != nil {
		t.Fatal(err)
	}
	kept, _ := movies.FindByNotionPageID(ctx, "mv-keep")
	if kept == nil || kept.Status != "Vista" || kept.Title != "Dune" || kept.Genres != existingGenres || kept.LastSyncAt == nil || !kept.LastSyncAt.Equal(realEdit) {
		t.Fatalf("enrichMovies corrupted existing movie or lost real last_edited_time: %+v", kept)
	}

	// 4. HLTB no sobreescribe Jugando y juegos nuevos >1h se crean como Jugando (no Jugado).
	hltb := 12.0
	upd := buildUpdatePayload(ctx, ports.NotionPageDelta{
		ID: "g-playing",
		Properties: map[string]any{
			"Estado":         map[string]any{"status": map[string]any{"name": "Jugando"}},
			"Horas Jugadas":  map[string]any{"number": 20.0},
			"HLTB Principal": map[string]any{"number": hltb},
		},
	}, ports.SteamOwnedGame{AppID: 1, Name: "Test"}, 25.0, "Jugando", nil, nil, nil)
	if _, hasEstado := upd.props["Estado"]; hasEstado || upd.status != "Jugando" {
		t.Fatalf("HLTB auto-completion must not overwrite Jugando status: %+v", upd)
	}
	if _, hasCulm := upd.props["Fecha de Culminación (primera campaña)"]; hasCulm {
		t.Fatalf("HLTB auto-completion must not set completion date on Jugando game")
	}
	_, _, _, newStatus, _ := buildCreatePayload(ports.SteamOwnedGame{AppID: 2, Name: "New"}, 15.0, nil, ports.HltbEstimate{MainHours: &hltb}, "", "")
	if newStatus != "Jugando" {
		t.Fatalf("expected new Steam game >1h without completion evidence to be Jugando, got %q", newStatus)
	}
}
