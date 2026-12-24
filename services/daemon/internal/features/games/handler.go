package games

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/enrich"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// GameSyncStats resume la sincronización Notion -> SQLite de juegos.
type GameSyncStats struct {
	Processed      int `json:"processed"`
	Updated        int `json:"updated"`
	Created        int `json:"created"`
	Deleted        int `json:"deleted"`
	BlocksRead     int `json:"blocksRead"`
	Errors         int `json:"errors"`
	GamesProcessed int `json:"gamesProcessed"`
	GamesUpdated   int `json:"gamesUpdated"`
	GamesCreated   int `json:"gamesCreated"`
	GamesDeleted   int `json:"gamesDeleted"`
	DurationMs     int `json:"durationMs"`
}

type Syncer interface {
	SyncGames(ctx context.Context, forceFullSync bool) (GameSyncStats, error)
}

type Enricher interface {
	GetEnrichment(ctx context.Context, targetType, targetID string) (*domain.AiEnrichmentResult, error)
	EnrichGame(ctx context.Context, idOrSlug string, opts enrich.EnrichOptions) (*enrich.EnrichedGameOutcome, error)
}

type Handler struct {
	games       ports.GameRepo
	enrichments ports.AiEnrichmentRepo
	syncer      Syncer
	enricher    Enricher
	broadcaster ports.EventBroadcaster
}

func NewHandler(games ports.GameRepo, enrichments ports.AiEnrichmentRepo, syncer Syncer, enricher Enricher, broadcaster ports.EventBroadcaster) *Handler {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &Handler{games: games, enrichments: enrichments, syncer: syncer, enricher: enricher, broadcaster: broadcaster}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/games", h.List)
	mux.HandleFunc("POST /api/games/sync", h.Sync)
	mux.HandleFunc("GET /api/games/{id}", h.GetByID)
	mux.HandleFunc("GET /api/games/{id}/enrichment", h.GetEnrichment)
	mux.HandleFunc("POST /api/games/{id}/enrich", h.Enrich)
}

func (h *Handler) findByIDOrSlug(ctx context.Context, id string) (*domain.Game, error) {
	game, err := h.games.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if game == nil {
		game, err = h.games.FindByCleanTitle(ctx, id)
	}
	return game, err
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	filter := parseListFilter(r.URL.Query())
	items, total, err := h.games.List(r.Context(), filter)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar videojuegos.")
		return
	}
	ids := make([]string, len(items))
	for i, g := range items {
		ids[i] = g.ID
	}
	enrichMap, err := h.enrichments.FindManyByTargets(r.Context(), "GAME", ids)
	if err != nil {
		enrichMap = map[string]domain.AiEnrichmentResult{}
	}
	dtos := make([]domain.GameDTO, 0, len(items))
	for _, g := range items {
		var en *domain.AiEnrichmentResult
		if v, ok := enrichMap[g.ID]; ok {
			cp := v
			en = &cp
		}
		dtos = append(dtos, g.ToDTO(en))
	}
	pagLimit := filter.Limit
	pagOffset := filter.Offset
	if filter.All {
		pagLimit = total
		pagOffset = 0
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"data":    dtos,
		"pagination": map[string]int{
			"total":  total,
			"limit":  pagLimit,
			"offset": pagOffset,
		},
	})
}

func (h *Handler) GetByID(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	game, err := h.findByIDOrSlug(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar videojuego.")
		return
	}
	if game == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Videojuego con ID o slug '%s' no encontrado", id))
		return
	}
	en, _ := h.enrichments.GetParsedEnrichment(r.Context(), "GAME", game.ID)
	httpx.WriteSuccess(w, http.StatusOK, game.ToDTO(en))
}

func (h *Handler) GetEnrichment(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	game, err := h.findByIDOrSlug(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar videojuego.")
		return
	}
	if game == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Videojuego con ID o slug '%s' no encontrado", id))
		return
	}
	en, err := h.enricher.GetEnrichment(r.Context(), "GAME", game.ID)
	if err != nil || en == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Enriquecimiento IA no encontrado para el videojuego '%s'", game.Title))
		return
	}
	httpx.WriteSuccess(w, http.StatusOK, en)
}

func (h *Handler) Enrich(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	body := parseEnrichBody(r.Body)
	res, err := h.enricher.EnrichGame(r.Context(), id, enrich.EnrichOptions{Force: body.Force, Model: body.Model})
	if err != nil {
		if errors.Is(err, enrich.ErrNotFound) {
			httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Videojuego con ID o slug '%s' no encontrado", id))
			return
		}
		slog.Error("game_enrich_failed", "id", id, "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Error al enriquecer videojuego con IA.")
		return
	}
	h.broadcaster.Publish("catalog_updated", map[string]any{"entity": "games", "action": "enrich", "gameId": res.Game.ID})
	httpx.WriteSuccess(w, http.StatusOK, map[string]any{
		"gameId":     res.Game.ID,
		"title":      res.Game.Title,
		"enrichment": res.Enrichment,
		"cached":     res.Cached,
	})
}

func (h *Handler) Sync(w http.ResponseWriter, r *http.Request) {
	if h.syncer == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Servicio de sincronización no disponible.")
		return
	}
	body := parseSyncBody(r.Body)
	stats, err := h.syncer.SyncGames(r.Context(), body.ForceFullSync)
	if err != nil {
		slog.Error("games_sync_failed", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Error al sincronizar videojuegos desde Notion.")
		return
	}
	if stats.Updated+stats.Created+stats.Deleted > 0 {
		h.broadcaster.Publish("catalog_updated", map[string]any{"entity": "games", "action": "sync", "stats": stats})
	}
	httpx.WriteSuccess(w, http.StatusOK, stats)
}
