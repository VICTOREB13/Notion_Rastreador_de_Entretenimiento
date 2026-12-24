package enrich

import (
	"encoding/json"
	"errors"
	"io"
	"strings"
)

// BatchRequest valida la carga opcional de POST /api/enrich/batch.
type BatchRequest struct {
	Limit      int    `json:"limit"`
	DelayMs    int    `json:"delayMs"`
	TargetType string `json:"targetType"`
	Force      bool   `json:"force"`
	Model      string `json:"model"`
}

func ParseBatchRequest(r io.Reader) (BatchRequest, error) {
	req := BatchRequest{
		Limit:      10,
		DelayMs:    1000,
		TargetType: "ALL",
		Force:      false,
	}
	if r == nil {
		return req, nil
	}
	body, err := io.ReadAll(io.LimitReader(r, 1<<20))
	if err != nil {
		return req, err
	}
	if len(strings.TrimSpace(string(body))) == 0 {
		return req, nil
	}
	var raw struct {
		Limit      *int   `json:"limit"`
		DelayMs    *int   `json:"delayMs"`
		TargetType string `json:"targetType"`
		Force      bool   `json:"force"`
		Model      string `json:"model"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		return req, errors.New("JSON inválido en el cuerpo de solicitud")
	}
	if raw.Limit != nil {
		req.Limit = *raw.Limit
	}
	if raw.DelayMs != nil {
		req.DelayMs = *raw.DelayMs
	}
	req.Force = raw.Force
	req.Model = raw.Model
	if req.Limit < 1 || req.Limit > 100 {
		return req, errors.New("limit debe estar entre 1 y 100")
	}
	if req.DelayMs < 0 || req.DelayMs > 5000 {
		return req, errors.New("delayMs debe estar entre 0 y 5000")
	}
	if raw.TargetType != "" {
		req.TargetType = strings.ToUpper(raw.TargetType)
	}
	if req.TargetType != "ALL" && req.TargetType != "GAME" && req.TargetType != "MOVIE" {
		return req, errors.New("targetType debe ser ALL, GAME o MOVIE")
	}
	return req, nil
}

// BatchItemDetail describe el resultado unitario dentro del lote.
type BatchItemDetail struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Type    string `json:"type"`
	Success bool   `json:"success"`
	Error   string `json:"error,omitempty"`
}

// BatchResult resume el procesamiento de POST /api/enrich/batch.
type BatchResult struct {
	TotalPending int               `json:"totalPending"`
	Processed    int               `json:"processed"`
	Success      int               `json:"success"`
	Errors       int               `json:"errors"`
	Details      []BatchItemDetail `json:"details"`
}
