package media

import (
	"context"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type Handler struct {
	games  ports.GameRepo
	movies ports.MovieRepo
	notion ports.NotionClient
	cache  ports.CoverCache
}

func NewHandler(games ports.GameRepo, movies ports.MovieRepo, notion ports.NotionClient, cache ports.CoverCache) *Handler {
	return &Handler{games: games, movies: movies, notion: notion, cache: cache}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/media/notion/{entity}/{id}", h.ServeNotionCover)
}

func (h *Handler) ServeNotionCover(w http.ResponseWriter, r *http.Request) {
	entity := strings.ToLower(strings.TrimSpace(r.PathValue("entity")))
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httpx.WriteError(w, http.StatusBadRequest, "Identificador requerido.")
		return
	}
	var canonicalEntity string
	var resolvedID, notionPageID string
	var coverURL, expiryAt *string

	switch entity {
	case "games", "game":
		canonicalEntity = "games"
		g, err := h.games.FindByID(r.Context(), id)
		if err == nil && g == nil {
			g, err = h.games.FindByCleanTitle(r.Context(), id)
		}
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar portada.")
			return
		}
		if g == nil {
			httpx.WriteError(w, http.StatusNotFound, "Videojuego no encontrado.")
			return
		}
		resolvedID, notionPageID, coverURL, expiryAt = g.ID, g.NotionPageID, g.CoverURL, g.CoverExpiryAt
	case "movies", "movie":
		canonicalEntity = "movies"
		m, err := h.movies.FindByID(r.Context(), id)
		if err == nil && m == nil {
			m, err = h.movies.FindByCleanTitle(r.Context(), id)
		}
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar portada.")
			return
		}
		if m == nil {
			httpx.WriteError(w, http.StatusNotFound, "Película no encontrada.")
			return
		}
		resolvedID, notionPageID, coverURL, expiryAt = m.ID, m.NotionPageID, m.PosterURL, m.CoverExpiryAt
	default:
		httpx.WriteError(w, http.StatusBadRequest, "Entidad inválida: use 'games' o 'movies'.")
		return
	}

	now := time.Now().UTC()
	cached, _ := h.cache.Load(canonicalEntity, resolvedID)
	if cached != nil && !domain.IsExpirySoon(cached.ExpiryAt, now) && !domain.IsExpirySoon(expiryAt, now) {
		writeImage(w, cached)
		return
	}

	// Refresca URL firmada desde Notion sin depender nunca de lastSyncAt.
	targetURL := ""
	if coverURL != nil {
		targetURL = *coverURL
	}
	var freshExpiry *string
	refreshed := false
	canRefresh := h.notion != nil && notionPageID != "" && !strings.HasPrefix(notionPageID, "steam-auto-")
	if (targetURL == "" || domain.IsExpirySoon(expiryAt, now) || (cached != nil && domain.IsExpirySoon(cached.ExpiryAt, now))) && canRefresh {
		refreshed = true
		if ref := h.refreshCoverFromNotion(r.Context(), notionPageID); ref.URL != "" {
			targetURL = ref.URL
			freshExpiry = ref.ExpiryAt
		}
	}
	if targetURL == "" {
		if cached != nil {
			slog.Warn("media_cover_stale_fallback", "entity", canonicalEntity, "id", resolvedID, "reason", "empty_remote_url")
			writeImage(w, cached)
			return
		}
		httpx.WriteError(w, http.StatusNotFound, "Portada no disponible.")
		return
	}

	stored, err := h.cache.FetchAndStore(r.Context(), canonicalEntity, resolvedID, targetURL)
	if err != nil {
		if canRefresh && !refreshed {
			if ref := h.refreshCoverFromNotion(r.Context(), notionPageID); ref.URL != "" {
				targetURL = ref.URL
				freshExpiry = ref.ExpiryAt
				stored, err = h.cache.FetchAndStore(r.Context(), canonicalEntity, resolvedID, targetURL)
			}
		}
		if err != nil {
			if cached != nil {
				slog.Warn("media_cover_stale_fallback", "entity", canonicalEntity, "id", resolvedID, "error", err)
				writeImage(w, cached)
				return
			}
			httpx.WriteError(w, http.StatusBadGateway, "No se pudo descargar la portada remota.")
			return
		}
	}
	finalExpiry := domain.FirstNonNil(freshExpiry, stored.ExpiryAt)
	if canonicalEntity == "games" {
		_ = h.games.UpdateCoverCache(r.Context(), resolvedID, &targetURL, &stored.LocalPath, finalExpiry)
	} else {
		_ = h.movies.UpdateCoverCache(r.Context(), resolvedID, &targetURL, &stored.LocalPath, finalExpiry)
	}
	writeImage(w, stored)
}

func writeImage(w http.ResponseWriter, c *ports.CachedCover) {
	ct := strings.ToLower(strings.TrimSpace(strings.Split(c.ContentType, ";")[0]))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	if ct == "image/svg+xml" {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", `attachment; filename="cover.svg"`)
	} else {
		w.Header().Set("Content-Type", c.ContentType)
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(c.Data)
}

func (h *Handler) refreshCoverFromNotion(ctx context.Context, pageID string) domain.NotionCoverRef {
	page, err := h.notion.GetPage(ctx, pageID)
	if err != nil || page == nil {
		return domain.NotionCoverRef{}
	}
	return domain.ExtractNotionCover(page.Properties, page.Cover, page.Icon)
}
