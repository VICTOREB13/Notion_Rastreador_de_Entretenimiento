package enrich

import (
	"log/slog"
	"net/http"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/enrich/batch", h.Batch)
}

func (h *Handler) Batch(w http.ResponseWriter, r *http.Request) {
	req, err := ParseBatchRequest(r.Body)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	res, err := h.svc.EnrichBatch(r.Context(), req)
	if err != nil {
		slog.Error("enrich_batch_failed", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Error al procesar enriquecimiento en lote.")
		return
	}
	httpx.WriteSuccess(w, http.StatusOK, res)
}
