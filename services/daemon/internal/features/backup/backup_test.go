package backup

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"context"
	"testing"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func TestBackup_ExportMasksSecrets(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "backup.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	key := "secret-gemini-key"
	_, _ = sqlite.NewAiSettingsRepo(db, "gemini-2.5-flash").UpdateSettings(ctx, ports.AiSettingsUpdate{GeminiAPIKey: &key})

	mux := http.NewServeMux()
	NewHandler(sqlite.NewBackupRepo(db)).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/backup/export", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if cd := rec.Header().Get("Content-Disposition"); cd != `attachment; filename="notion-entertainment-backup.json"` {
		t.Fatalf("unexpected Content-Disposition: %q", cd)
	}
	var snap ports.BackupSnapshot
	if err := json.Unmarshal(rec.Body.Bytes(), &snap); err != nil {
		t.Fatal(err)
	}
	if snap.Version != "1.0" || snap.Data.AiSettings[0].GeminiAPIKey == nil || *snap.Data.AiSettings[0].GeminiAPIKey != "***" {
		t.Fatalf("unexpected snapshot: %+v", snap)
	}
}
