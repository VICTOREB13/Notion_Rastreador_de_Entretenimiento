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
	notionSync    *NotionSyncService
	steamPush     *SteamPushService
	movieMetadata *MovieMetadataService
	broadcaster   ports.EventBroadcaster
}

func NewHandler(ns *NotionSyncService, sp *SteamPushService, mm *MovieMetadataService, broadcaster ports.EventBroadcaster) *Handler {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &Handler{notionSync: ns, steamPush: sp, movieMetadata: mm, broadcaster: broadcaster}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/sync/trigger", h.Trigger)
	mux.HandleFunc("POST /api/sync/notion", h.SyncNotion)
}

func (h *Handler) Trigger(w http.ResponseWriter, r *http.Request) {
	gameStats, err := h.steamPush.SyncSteamToNotion(r.Context())
	if err != nil {
		slog.Error("sync_trigger_games_failed", "error", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{
			"success": false,
			"error":   map[string]string{"message": "Error al ejecutar la sincronización manual."},
		})
		return
	}
	movieStats, err := h.movieMetadata.EnrichMovies(r.Context())
	if err != nil {
		slog.Error("sync_trigger_movies_failed", "error", err)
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
	if !h.notionSync.IsConfigured() {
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
	gameStats, err := h.notionSync.SyncGames(r.Context(), forceFull)
	if err != nil {
		slog.Error("sync_notion_games_failed", "error", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{
			"success": false,
			"error":   map[string]string{"message": "Error al sincronizar con Notion."},
		})
		return
	}
	movieStats, err := h.notionSync.SyncMovies(r.Context(), forceFull)
	if err != nil {
		slog.Error("sync_notion_movies_failed", "error", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{
			"success": false,
			"error":   map[string]string{"message": "Error al sincronizar con Notion."},
		})
		return
	}
	h.broadcaster.Publish("catalog_updated", map[string]any{"source": "notion_sync", "games": gameStats, "movies": movieStats})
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
