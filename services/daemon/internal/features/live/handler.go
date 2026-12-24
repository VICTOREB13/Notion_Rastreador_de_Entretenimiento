package live

import (
	"net/http"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/live/status", h.Status)
	mux.HandleFunc("POST /api/live/check", h.Check)
}

func (h *Handler) Status(w http.ResponseWriter, r *http.Request) {
	status, err := h.svc.GetStatus(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al consultar estado en vivo.")
		return
	}
	httpx.WriteSuccess(w, http.StatusOK, status)
}

func (h *Handler) Check(w http.ResponseWriter, r *http.Request) {
	status, err := h.svc.Check(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al comprobar Steam en vivo.")
		return
	}
	httpx.WriteSuccess(w, http.StatusOK, status)
}
