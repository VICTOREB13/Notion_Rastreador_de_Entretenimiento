package analytics

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/adapters/sqlite"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func TestAnalytics_SummaryStreakAndGenres(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open("file:" + filepath.Join(t.TempDir(), "analytics.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := sqlite.Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	games := sqlite.NewGameRepo(db)
	movies := sqlite.NewMovieRepo(db)
	sessions := sqlite.NewSessionRepo(db)
	daily := sqlite.NewDailyPlaytimeRepo(db)

	gGenres := `["RPG","Acción"]`
	g, _ := games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: "g1", Title: "Elden Ring", PlaytimeForever: 100, HasPlaytime: true,
		Status: "Jugado", Genres: &gGenres,
	})
	mGenres := `["Acción","Sci-Fi"]`
	_, _ = movies.Upsert(ctx, ports.MovieUpsert{
		NotionPageID: "m1", Title: "Blade Runner", Status: "Vista", Genres: &mGenres,
	})
	today := domain.FormatLocalDate(time.Now())
	_, _ = daily.RecordPlaytime(ctx, today, g.ID, 120)

	mux := http.NewServeMux()
	NewHandler(sqlite.NewAnalyticsRepo(db, sessions, daily)).RegisterRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/analytics?days=30", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var resp struct {
		Success bool                    `json:"success"`
		Data    domain.AnalyticsPayload `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	if !resp.Success || resp.Data.Summary.TotalGames != 1 || resp.Data.Summary.EstimatedWatchTimeHours != 2.0 {
		t.Fatalf("unexpected analytics summary: %+v", resp.Data.Summary)
	}
	if resp.Data.Summary.CurrentStreakDays != 1 || resp.Data.GenreDistribution[0].Genre != "Acción" || resp.Data.GenreDistribution[0].Count != 2 {
		t.Fatalf("unexpected streak/genres: %+v", resp.Data)
	}
}
