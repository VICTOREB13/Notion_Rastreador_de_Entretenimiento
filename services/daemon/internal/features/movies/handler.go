package movies

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/features/enrich"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// MovieSyncStats resume la sincronización Notion -> SQLite de películas.
type MovieSyncStats struct {
	Processed       int `json:"processed"`
	Updated         int `json:"updated"`
	Created         int `json:"created"`
	Deleted         int `json:"deleted"`
	BlocksRead      int `json:"blocksRead"`
	Errors          int `json:"errors"`
	MoviesProcessed int `json:"moviesProcessed"`
	MoviesUpdated   int `json:"moviesUpdated"`
	MoviesCreated   int `json:"moviesCreated"`
	MoviesDeleted   int `json:"moviesDeleted"`
	DurationMs      int `json:"durationMs"`
}

type Syncer interface {
	SyncMovies(ctx context.Context, forceFullSync bool) (MovieSyncStats, error)
}

type Enricher interface {
	GetEnrichment(ctx context.Context, targetType, targetID string) (*domain.AiEnrichmentResult, error)
	EnrichMovie(ctx context.Context, idOrSlug string, opts enrich.EnrichOptions) (*enrich.EnrichedMovieOutcome, error)
}

type Handler struct {
	movies      ports.MovieRepo
	enrichments ports.AiEnrichmentRepo
	syncer      Syncer
	enricher    Enricher
	broadcaster ports.EventBroadcaster
}

func NewHandler(movies ports.MovieRepo, enrichments ports.AiEnrichmentRepo, syncer Syncer, enricher Enricher, broadcaster ports.EventBroadcaster) *Handler {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &Handler{movies: movies, enrichments: enrichments, syncer: syncer, enricher: enricher, broadcaster: broadcaster}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/movies", h.List)
	mux.HandleFunc("GET /api/movies/{id}", h.GetByID)
	mux.HandleFunc("GET /api/movies/{id}/enrichment", h.GetEnrichment)
	mux.HandleFunc("POST /api/movies/{id}/enrich", h.EnrichByID)
	mux.HandleFunc("POST /api/movies/sync", h.Sync)
	mux.HandleFunc("POST /api/movies/enrich", h.LegacyEnrich)
}

func (h *Handler) findByIDOrSlug(ctx context.Context, id string) (*domain.Movie, error) {
	movie, err := h.movies.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if movie == nil {
		movie, err = h.movies.FindByCleanTitle(ctx, id)
	}
	if err != nil || movie != nil {
		return movie, err
	}
	target := domain.CleanGameTitle(id)
	if target == "" {
		return nil, nil
	}
	all, _, err := h.movies.List(ctx, ports.MovieFilter{All: true})
	if err != nil {
		return nil, err
	}
	var match *domain.Movie
	for i := range all {
		if domain.CleanGameTitle(all[i].Title) == target {
			if match != nil {
				return nil, nil // Ambiguo (ej. remakes Dune 1984 vs Dune 2021).
			}
			match = &all[i]
		}
	}
	return match, nil
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	filter := parseListFilter(r.URL.Query())
	items, total, err := h.movies.List(r.Context(), filter)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar películas.")
		return
	}
	ids := make([]string, len(items))
	for i, m := range items {
		ids[i] = m.ID
	}
	enrichMap, err := h.enrichments.FindManyByTargets(r.Context(), "MOVIE", ids)
	if err != nil {
		enrichMap = map[string]domain.AiEnrichmentResult{}
	}
	dtos := make([]domain.MovieDTO, 0, len(items))
	for _, m := range items {
		var en *domain.AiEnrichmentResult
		if v, ok := enrichMap[m.ID]; ok {
			cp := v
			en = &cp
		}
		dtos = append(dtos, m.ToDTO(en))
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
	movie, err := h.findByIDOrSlug(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar película.")
		return
	}
	if movie == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Película con ID o slug '%s' no encontrada", id))
		return
	}
	en, _ := h.enrichments.GetParsedEnrichment(r.Context(), "MOVIE", movie.ID)
	httpx.WriteSuccess(w, http.StatusOK, movie.ToDTO(en))
}

func (h *Handler) GetEnrichment(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	movie, err := h.findByIDOrSlug(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar película.")
		return
	}
	if movie == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Película con ID o slug '%s' no encontrada", id))
		return
	}
	en, err := h.enricher.GetEnrichment(r.Context(), "MOVIE", movie.ID)
	if err != nil || en == nil {
		httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Enriquecimiento IA no encontrado para la película '%s'", movie.Title))
		return
	}
	httpx.WriteSuccess(w, http.StatusOK, en)
}

func (h *Handler) EnrichByID(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	body, err := parseEnrichBody(r.Body, false)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	res, err := h.enricher.EnrichMovie(r.Context(), id, enrich.EnrichOptions{Force: body.Force, Model: body.Model})
	if err != nil {
		if errors.Is(err, enrich.ErrNotFound) {
			httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Película con ID o slug '%s' no encontrada", id))
			return
		}
		slog.Error("movie_enrich_failed", "id", id, "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Error al enriquecer película con IA.")
		return
	}
	h.broadcaster.Publish("catalog_updated", map[string]any{"entity": "movies", "action": "enrich", "movieId": res.Movie.ID})
	httpx.WriteSuccess(w, http.StatusOK, map[string]any{
		"movieId":    res.Movie.ID,
		"title":      res.Movie.Title,
		"enrichment": res.Enrichment,
		"cached":     res.Cached,
	})
}

func (h *Handler) LegacyEnrich(w http.ResponseWriter, r *http.Request) {
	body, err := parseEnrichBody(r.Body, true)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	res, err := h.enricher.EnrichMovie(r.Context(), body.MovieID, enrich.EnrichOptions{Force: body.Force, Model: body.Model})
	if err != nil {
		if errors.Is(err, enrich.ErrNotFound) {
			httpx.WriteError(w, http.StatusNotFound, fmt.Sprintf("Película con ID '%s' no encontrada", body.MovieID))
			return
		}
		slog.Error("movie_legacy_enrich_failed", "movieId", body.MovieID, "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Error al enriquecer película con IA.")
		return
	}
	h.broadcaster.Publish("catalog_updated", map[string]any{"entity": "movies", "action": "enrich", "movieId": res.Movie.ID})
	httpx.WriteSuccess(w, http.StatusOK, map[string]any{
		"id":         res.Movie.ID,
		"tmdbId":     res.Movie.TmdbID,
		"enriched":   true,
		"enrichment": res.Enrichment,
		"cached":     res.Cached,
	})
}

func (h *Handler) Sync(w http.ResponseWriter, r *http.Request) {
	if h.syncer == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Servicio de sincronización no disponible.")
		return
	}
	var body struct {
		ForceFullSync bool `json:"forceFullSync"`
	}
	if r.Body != nil {
		_ = json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body)
	}
	stats, err := h.syncer.SyncMovies(r.Context(), body.ForceFullSync)
	if err != nil {
		slog.Error("movies_sync_failed", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Error al sincronizar películas desde Notion.")
		return
	}
	if stats.Updated+stats.Created+stats.Deleted > 0 {
		h.broadcaster.Publish("catalog_updated", map[string]any{"entity": "movies", "action": "sync", "stats": stats})
	}
	httpx.WriteSuccess(w, http.StatusOK, stats)
}
