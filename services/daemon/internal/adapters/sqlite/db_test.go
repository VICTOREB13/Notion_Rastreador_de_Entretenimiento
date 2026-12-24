package sqlite

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func TestSQLite_DSNValidationAndStrictPragmas(t *testing.T) {
	if _, _, err := BuildValidatedDSN("file:test.db?_pragma=foreign_keys(1);ATTACH 'x.db' AS x"); err == nil {
		t.Fatal("expected rejection for semicolon injection in DATABASE_URL")
	}
	if _, _, err := BuildValidatedDSN("file:test.db?_pragma=journal_mode(OFF)"); err == nil {
		t.Fatal("expected rejection for _pragma query param in DATABASE_URL")
	}
	dsn, _, err := BuildValidatedDSN("file:./data/entertainment.db")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	wantSuffix := "?_busy_timeout=15000&_journal_mode=WAL&_synchronous=NORMAL&_foreign_keys=on&_txlock=immediate"
	if len(dsn) < len(wantSuffix) || dsn[len(dsn)-len(wantSuffix):] != wantSuffix {
		t.Fatalf("unexpected DSN: %s", dsn)
	}
}

func TestSQLite_MigrateCoalesceStrictIdentityAndBackupMasking(t *testing.T) {
	ctx := context.Background()
	dbPath := filepath.Join(t.TempDir(), "entertainment.db")
	db, err := Open("file:" + dbPath)
	if err != nil {
		t.Fatalf("Open failed: %v", err)
	}
	defer db.Close()

	if err := Migrate(ctx, db); err != nil {
		t.Fatalf("Migrate failed: %v", err)
	}
	if err := Migrate(ctx, db); err != nil {
		t.Fatalf("second Migrate not idempotent: %v", err)
	}
	if !SchemaReady(ctx, db) {
		t.Fatal("expected SchemaReady=true")
	}

	var mode string
	if err := db.QueryRowContext(ctx, "PRAGMA journal_mode;").Scan(&mode); err != nil || mode != "wal" {
		t.Fatalf("expected WAL mode, got %q (err=%v)", mode, err)
	}

	games := NewGameRepo(db)
	movies := NewMovieRepo(db)
	daily := NewDailyPlaytimeRepo(db)
	sessions := NewSessionRepo(db)
	settings := NewAiSettingsRepo(db, "gemini-2.5-flash")
	backup := NewBackupRepo(db)

	appID := 1091500
	g1, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "steam-auto-1091500", Title: "Cyberpunk 2077", SteamAppID: &appID,
		PlaytimeForever: 10, HasPlaytime: true, Status: "Jugando",
	})
	if err != nil {
		t.Fatalf("upsert g1: %v", err)
	}
	// Fila provisional steam-auto-* sí se fusiona con su página real de Notion.
	g2, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-2", Title: "Cyberpunk 2077®",
		PlaytimeForever: 25, HasPlaytime: true, Status: "Jugado",
	})
	if err != nil {
		t.Fatalf("upsert g2: %v", err)
	}
	if g2.ID != g1.ID || g2.PlaytimeForever != 25 || g2.Status != "Jugado" {
		t.Fatalf("expected steam-auto coalesced into page-2, got g1=%s g2=%+v", g1.ID, g2)
	}

	// Dos páginas activas distintas de Notion NO se fusionan ni se borran.
	gOther, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-distinct", Title: "Cyberpunk 2077", Status: "Por Jugar",
	})
	if err != nil || gOther.ID == g2.ID {
		t.Fatalf("expected distinct Notion pages kept separate, got g2=%s gOther=%+v err=%v", g2.ID, gOther, err)
	}
	// Upsert con placeholder steam-auto-* nunca degrada page-distinct ni page-2.
	_, err = games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "steam-auto-999999", Title: "Cyberpunk 2077",
	})
	if err != nil {
		t.Fatal(err)
	}
	if stillThere, _ := games.FindByNotionPageID(ctx, "page-distinct"); stillThere == nil {
		t.Fatal("placeholder upsert must not overwrite active page-distinct notionPageId")
	}
	if stillP2, _ := games.FindByNotionPageID(ctx, "page-2"); stillP2 == nil || stillP2.Status != "Jugado" {
		t.Fatalf("placeholder upsert must preserve active page-2 notionPageId and status, got %+v", stillP2)
	}
	// Placeholder steam-auto-* real preexistente promovido a page-real-1 NO fusiona ni borra page-distinct.
	nowMs := time.Now().UTC().UnixMilli()
	if _, err := db.ExecContext(ctx,
		`INSERT INTO "games" ("id","notionPageId","title","cleanTitle","playtimeForever","playtimeNotion","genres","notionGenres","platform","status","createdAt","updatedAt") VALUES (?,?,?,?,0,0,'[]','[]','PC','Jugando',?,?)`,
		"ph-1", "steam-auto-999999", "Cyberpunk 2077", "cyberpunk 2077", nowMs, nowMs); err != nil {
		t.Fatal(err)
	}
	gPromoted, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-real-1", Title: "Cyberpunk 2077", Status: "Jugando",
	})
	if err != nil {
		t.Fatal(err)
	}
	if gPromoted.ID != "ph-1" || gPromoted.NotionPageID != "page-real-1" {
		t.Fatalf("expected placeholder promoted to page-real-1, got %+v", gPromoted)
	}
	if stillThere, _ := games.FindByNotionPageID(ctx, "page-distinct"); stillThere == nil {
		t.Fatal("coalesceGameDuplicates must not delete active page-distinct when promoting placeholder to page-real-1")
	}
	if err := games.Delete(ctx, gPromoted.ID); err != nil {
		t.Fatal(err)
	}
	if err := games.Delete(ctx, gOther.ID); err != nil {
		t.Fatal(err)
	}

	// Merge no autoritativo conserva candado Jugado -> Por Jugar.
	gLocked, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-2", Title: "Cyberpunk 2077", Status: "Por Jugar",
	})
	if err != nil || gLocked.Status != "Jugado" {
		t.Fatalf("expected non-authoritative lock preserved, got %+v (err=%v)", gLocked, err)
	}
	// Pull autoritativo desde Notion sí permite revertir estado, horas y limpiar campos.
	emptyGenres := "[]"
	gAuth, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-2", Title: "Cyberpunk 2077", Status: "Por Jugar",
		PlaytimeForever: 4.5, HasPlaytime: true, PlaytimeNotion: 4.5, HasPlaytimeNotion: true,
		Genres: &emptyGenres, NotionGenres: &emptyGenres, AuthoritativeReplace: true,
	})
	if err != nil || gAuth.Status != "Por Jugar" || gAuth.PlaytimeForever != 4.5 || gAuth.Genres != "[]" {
		t.Fatalf("expected authoritative replace to apply Notion values, got %+v err=%v", gAuth, err)
	}

	// Remakes Dune (1984) vs Dune (2021) coexisten sin colisión ni borrado.
	y1984, y2021 := 1984, 2021
	m1, _ := movies.Upsert(ctx, ports.MovieUpsert{NotionPageID: "mv-1984", Title: "Dune", Year: &y1984, Status: "Vista"})
	m2, _ := movies.Upsert(ctx, ports.MovieUpsert{NotionPageID: "mv-2021", Title: "Dune", Year: &y2021, Status: "Por Ver"})
	if m1 == nil || m2 == nil || m1.ID == m2.ID || m1.CleanTitle == m2.CleanTitle {
		t.Fatalf("expected separate Dune remakes, got m1=%+v m2=%+v", m1, m2)
	}
	// Placeholder de película promovido a mv-real-a NO fusiona ni borra mv-2021.
	_, _ = movies.Upsert(ctx, ports.MovieUpsert{NotionPageID: "", Title: "Dune", Year: &y2021, Status: "Por Ver"})
	mProm, _ := movies.Upsert(ctx, ports.MovieUpsert{NotionPageID: "mv-real-a", Title: "Dune", Year: &y2021, Status: "Por Ver"})
	if stillMv, _ := movies.FindByNotionPageID(ctx, "mv-2021"); stillMv == nil {
		t.Fatal("coalesceMovieDuplicates must not delete active mv-2021 when promoting placeholder")
	}
	if mProm != nil && mProm.NotionPageID != "mv-2021" {
		_ = movies.Delete(ctx, mProm.ID)
	}

	if _, err := daily.RecordPlaytime(ctx, "2026-12-24", g1.ID, 45); err != nil {
		t.Fatalf("record playtime: %v", err)
	}
	if _, err := daily.RecordPlaytime(ctx, "2026-12-24", g1.ID, 15); err != nil {
		t.Fatalf("increment playtime: %v", err)
	}
	if _, err := sessions.StartSession(ctx, g1.ID, &appID, time.Now().Add(-30*time.Minute)); err != nil {
		t.Fatalf("start session: %v", err)
	}
	active, err := sessions.FindActiveSession(ctx)
	if err != nil || active == nil || active.Game == nil || active.Game.Title != "Cyberpunk 2077" {
		t.Fatalf("unexpected active session: %+v (err=%v)", active, err)
	}

	secret := "AIzaSuperSecret"
	if _, err := settings.UpdateSettings(ctx, ports.AiSettingsUpdate{GeminiAPIKey: &secret}); err != nil {
		t.Fatalf("update settings: %v", err)
	}
	snap, err := backup.ExportBackup(ctx)
	if err != nil {
		t.Fatalf("export backup: %v", err)
	}
	if snap.Counts["games"] != 1 || snap.Counts["movies"] != 2 || snap.Counts["aiSettings"] != 1 {
		t.Fatalf("unexpected backup counts: %+v", snap.Counts)
	}
	if snap.Data.AiSettings[0].GeminiAPIKey == nil || *snap.Data.AiSettings[0].GeminiAPIKey != "***" {
		t.Fatalf("expected masked geminiApiKey, got %+v", snap.Data.AiSettings[0].GeminiAPIKey)
	}
}
