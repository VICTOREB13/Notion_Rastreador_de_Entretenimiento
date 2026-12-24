package httpx

import (
	"encoding/json"
	"net/http"
)

// WriteJSON serializa una respuesta JSON con código HTTP explícito.
func WriteJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

// WriteError devuelve un error JSON estándar sin exponer detalles internos sensibles.
func WriteError(w http.ResponseWriter, status int, message string) {
	WriteJSON(w, status, map[string]any{
		"success": false,
		"error":   message,
	})
}

// WriteSuccess envuelve datos bajo el contrato { success: true, data }.
func WriteSuccess(w http.ResponseWriter, status int, data any) {
	WriteJSON(w, status, map[string]any{
		"success": true,
		"data":    data,
	})
}
