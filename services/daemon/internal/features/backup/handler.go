package backup

import (
	"encoding/json"
	"net/http"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type Handler struct {
	repo ports.BackupRepo
}

func NewHandler(repo ports.BackupRepo) *Handler { return &Handler{repo: repo} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/backup/export", h.Export)
}

func (h *Handler) Export(w http.ResponseWriter, r *http.Request) {
	snap, err := h.repo.ExportBackup(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al generar respaldo de base de datos.")
		return
	}
	raw, err := json.MarshalIndent(snap, "", "  ")
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al serializar respaldo de base de datos.")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="notion-entertainment-backup.json"`)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(raw)
}
