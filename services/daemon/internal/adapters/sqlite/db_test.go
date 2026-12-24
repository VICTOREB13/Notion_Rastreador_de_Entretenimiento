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

func TestSQLite_MigrateCoalesceAndBackupMasking(t *testing.T) {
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
	daily := NewDailyPlaytimeRepo(db)
	sessions := NewSessionRepo(db)
	settings := NewAiSettingsRepo(db, "gemini-2.5-flash")
	backup := NewBackupRepo(db)

	appID := 1091500
	g1, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-1", Title: "Cyberpunk 2077", SteamAppID: &appID,
		PlaytimeForever: 10, HasPlaytime: true, Status: "Jugando",
	})
	if err != nil {
		t.Fatalf("upsert g1: %v", err)
	}
	g2, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-2", Title: "Cyberpunk 2077®",
		PlaytimeForever: 25, HasPlaytime: true, Status: "Jugado",
	})
	if err != nil {
		t.Fatalf("upsert g2: %v", err)
	}
	if g2.ID != g1.ID {
		t.Fatalf("expected coalesced ID %s, got %s", g1.ID, g2.ID)
	}
	if g2.PlaytimeForever != 25 || g2.Status != "Jugado" {
		t.Fatalf("unexpected coalesced game state: %+v", g2)
	}

	// Verificar candado anti-regresión Jugado -> Por Jugar
	g3, err := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "page-2", Title: "Cyberpunk 2077", Status: "Por Jugar",
	})
	if err != nil || g3.Status != "Jugado" {
		t.Fatalf("expected Jugado lock preserved, got %+v (err=%v)", g3, err)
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
	if snap.Counts["games"] != 1 || snap.Counts["aiSettings"] != 1 {
		t.Fatalf("unexpected backup counts: %+v", snap.Counts)
	}
	if snap.Data.AiSettings[0].GeminiAPIKey == nil || *snap.Data.AiSettings[0].GeminiAPIKey != "***" {
		t.Fatalf("expected masked geminiApiKey, got %+v", snap.Data.AiSettings[0].GeminiAPIKey)
	}
}
