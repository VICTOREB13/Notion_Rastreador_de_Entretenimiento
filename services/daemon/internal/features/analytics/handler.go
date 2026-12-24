package analytics

import (
	"net/http"
	"strconv"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type Handler struct {
	repo ports.AnalyticsRepo
}

func NewHandler(repo ports.AnalyticsRepo) *Handler { return &Handler{repo: repo} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/analytics", h.Get)
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	days := 30
	if raw := r.URL.Query().Get("days"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil {
			if n < 1 {
				days = 1
			} else if n > 365 {
				days = 365
			} else {
				days = n
			}
		}
	}
	payload, err := h.repo.GetAnalytics(r.Context(), days)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al calcular analíticas.")
		return
	}
	httpx.WriteSuccess(w, http.StatusOK, payload)
}
