package sync

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type Handler struct {
	coordinator *SyncCoordinator
	broadcaster ports.EventBroadcaster
}

func NewHandler(coordinator *SyncCoordinator, broadcaster ports.EventBroadcaster) *Handler {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &Handler{coordinator: coordinator, broadcaster: broadcaster}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/sync/trigger", h.Trigger)
	mux.HandleFunc("POST /api/sync/notion", h.SyncNotion)
}

func (h *Handler) Trigger(w http.ResponseWriter, r *http.Request) {
	gameStats, movieStats, err := h.coordinator.TriggerFull(r.Context())
	if err != nil {
		slog.Error("sync_trigger_failed", "error", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{
			"success": false,
			"error":   map[string]string{"message": "Error al ejecutar la sincronización manual."},
		})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"message": "Sincronización manual completada con éxito.",
		"data": map[string]any{
			"games":     gameStats,
			"movies":    movieStats,
			"timestamp": time.Now().UTC().Format(time.RFC3339Nano),
		},
	})
}

func (h *Handler) SyncNotion(w http.ResponseWriter, r *http.Request) {
	if !h.coordinator.IsNotionConfigured() {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{
			"success": true,
			"skipped": true,
			"message": "Sincronización omitida: Notion no está configurado.",
			"data": map[string]any{
				"games":     GameSyncStats{},
				"movies":    MovieSyncStats{},
				"timestamp": time.Now().UTC().Format(time.RFC3339Nano),
			},
		})
		return
	}
	forceFull := true
	if r.Body != nil {
		var body struct {
			ForceFullSync *bool `json:"forceFullSync"`
		}
		if json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body) == nil && body.ForceFullSync != nil {
			forceFull = *body.ForceFullSync
		}
	}
	gameStats, movieStats, err := h.coordinator.SyncAllNotion(r.Context(), forceFull)
	if err != nil {
		slog.Error("sync_notion_failed", "error", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{
			"success": false,
			"error":   map[string]string{"message": "Error al sincronizar con Notion."},
		})
		return
	}
	totalChanges := gameStats.Updated + gameStats.Created + gameStats.Deleted +
		movieStats.Updated + movieStats.Created + movieStats.Deleted
	if totalChanges > 0 {
		h.broadcaster.Publish("catalog_updated", map[string]any{"source": "notion_sync", "games": gameStats, "movies": movieStats})
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"message": "Sincronización Notion ➔ App completada con éxito.",
		"data": map[string]any{
			"games":     gameStats,
			"movies":    movieStats,
			"timestamp": time.Now().UTC().Format(time.RFC3339Nano),
		},
	})
}
