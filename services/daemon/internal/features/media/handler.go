package media

import (
	"context"
	"net/http"
	"strings"
	"time"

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

	// Servir desde caché local en COVERS_DIR si ya existe y no expiró.
	if cached, err := h.cache.Load(canonicalEntity, resolvedID); err == nil && cached != nil && !isExpired(cached.ExpiryAt) {
		writeImage(w, cached)
		return
	}

	// Si la URL firmada expiró o no existe localmente, intentar refrescar desde Notion.
	targetURL := ""
	if coverURL != nil {
		targetURL = *coverURL
	}
	if (targetURL == "" || isExpired(expiryAt)) && h.notion != nil && notionPageID != "" && !strings.HasPrefix(notionPageID, "steam-auto-") {
		if fresh := h.refreshCoverFromNotion(r.Context(), notionPageID); fresh != "" {
			targetURL = fresh
		}
	}
	if targetURL == "" {
		httpx.WriteError(w, http.StatusNotFound, "Portada no disponible.")
		return
	}

	stored, err := h.cache.FetchAndStore(r.Context(), canonicalEntity, resolvedID, targetURL)
	if err != nil {
		// Reintento único con URL fresca de Notion si la anterior devolvió error/expiró.
		if h.notion != nil && notionPageID != "" && !strings.HasPrefix(notionPageID, "steam-auto-") {
			if fresh := h.refreshCoverFromNotion(r.Context(), notionPageID); fresh != "" && fresh != targetURL {
				targetURL = fresh
				stored, err = h.cache.FetchAndStore(r.Context(), canonicalEntity, resolvedID, targetURL)
			}
		}
		if err != nil {
			httpx.WriteError(w, http.StatusBadGateway, "No se pudo descargar la portada remota.")
			return
		}
	}
	if canonicalEntity == "games" {
		_ = h.games.UpdateCoverCache(r.Context(), resolvedID, &targetURL, &stored.LocalPath, stored.ExpiryAt)
	} else {
		_ = h.movies.UpdateCoverCache(r.Context(), resolvedID, &targetURL, &stored.LocalPath, stored.ExpiryAt)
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

func isExpired(exp *string) bool {
	if exp == nil || *exp == "" {
		return false
	}
	t, err := time.Parse(time.RFC3339, *exp)
	if err != nil {
		return false
	}
	return time.Now().UTC().After(t.Add(-1 * time.Minute))
}

func (h *Handler) refreshCoverFromNotion(ctx context.Context, pageID string) string {
	page, err := h.notion.GetPage(ctx, pageID)
	if err != nil || page == nil {
		return ""
	}
	if props := page.Properties; props != nil {
		for _, k := range []string{"Portada", "Poster", "Cover", "Banner", "Póster"} {
			if raw, ok := props[k].(map[string]any); ok {
				if files, ok := raw["files"].([]any); ok && len(files) > 0 {
					if f0, ok := files[0].(map[string]any); ok {
						if fileObj, ok := f0["file"].(map[string]any); ok {
							if u, _ := fileObj["url"].(string); u != "" {
								return u
							}
						}
						if extObj, ok := f0["external"].(map[string]any); ok {
							if u, _ := extObj["url"].(string); u != "" {
								return u
							}
						}
					}
				}
			}
		}
	}
	if page.Cover != nil {
		for _, k := range []string{"file", "external"} {
			if sub, ok := page.Cover[k].(map[string]any); ok {
				if u, _ := sub["url"].(string); u != "" {
					return u
				}
			}
		}
	}
	return ""
}
