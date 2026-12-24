package settings

import (
	"net/http"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/config"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/platform/httpx"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type Handler struct {
	cfg       config.Config
	repo      ports.AiSettingsRepo
	ai        ports.AIProvider
	startedAt time.Time
}

func NewHandler(cfg config.Config, repo ports.AiSettingsRepo, ai ports.AIProvider, startedAt time.Time) *Handler {
	if startedAt.IsZero() {
		startedAt = time.Now()
	}
	return &Handler{cfg: cfg, repo: repo, ai: ai, startedAt: startedAt}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/settings", h.GetSystem)
	mux.HandleFunc("GET /api/settings/ai", h.GetAI)
	mux.HandleFunc("PUT /api/settings/ai", h.UpdateAI)
	mux.HandleFunc("POST /api/settings/ai/test", h.TestAI)
}

func (h *Handler) GetSystem(w http.ResponseWriter, r *http.Request) {
	notionOK := h.cfg.NotionToken != "" && (h.cfg.NotionDatabaseIDGames != "" || h.cfg.NotionDatabaseIDMovies != "")
	steamOK := h.cfg.SteamKey != "" && h.cfg.SteamUserID != ""
	provider := "gemini"
	model := h.cfg.GeminiDefaultModel
	if model == "" {
		model = "gemini-2.5-flash"
	}
	geminiOK := h.cfg.GeminiAPIKey != ""

	if st, err := h.repo.GetSettings(r.Context()); err == nil && st != nil {
		provider = st.ActiveProvider
		model = st.SelectedModel
		geminiOK = geminiOK || (st.GeminiAPIKey != nil && *st.GeminiAPIKey != "")
	}
	httpx.WriteSuccess(w, http.StatusOK, map[string]any{
		"isNotionConnected": notionOK,
		"isSteamConnected":  steamOK,
		"isRawgConnected":   h.cfg.RawgKey != "",
		"isTmdbConnected":   h.cfg.TmdbKey != "",
		"isGeminiConnected": geminiOK,
		"activeProvider":    provider,
		"activeModel":       model,
		"daemonOnline":      true,
		"uptime":            time.Since(h.startedAt).Seconds(),
	})
}

func (h *Handler) GetAI(w http.ResponseWriter, r *http.Request) {
	model := h.cfg.GeminiDefaultModel
	if model == "" {
		model = "gemini-2.5-flash"
	}
	data := map[string]any{
		"activeProvider":     "gemini",
		"selectedModel":      model,
		"temperature":        0.35,
		"geminiConfigured":   h.cfg.GeminiAPIKey != "",
		"deepseekConfigured": false,
		"groqConfigured":     false,
		"ollamaBaseUrl":      "http://localhost:11434",
		"availableProviders": availableProviders,
	}
	if st, err := h.repo.GetSettings(r.Context()); err == nil && st != nil {
		ollama := "http://localhost:11434"
		if st.OllamaBaseURL != nil && *st.OllamaBaseURL != "" {
			ollama = *st.OllamaBaseURL
		}
		data["activeProvider"] = st.ActiveProvider
		data["selectedModel"] = st.SelectedModel
		data["temperature"] = st.Temperature
		data["geminiConfigured"] = (st.GeminiAPIKey != nil && *st.GeminiAPIKey != "") || h.cfg.GeminiAPIKey != ""
		data["deepseekConfigured"] = st.DeepseekAPIKey != nil && *st.DeepseekAPIKey != ""
		data["groqConfigured"] = st.GroqAPIKey != nil && *st.GroqAPIKey != ""
		data["ollamaBaseUrl"] = ollama
	}
	httpx.WriteSuccess(w, http.StatusOK, data)
}

func (h *Handler) UpdateAI(w http.ResponseWriter, r *http.Request) {
	in, err := parseUpdateBody(r.Body)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := h.repo.UpdateSettings(r.Context(), in); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Error al guardar configuración de IA.")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"message": "Configuración de IA actualizada y verificada con éxito.",
	})
}

func (h *Handler) TestAI(w http.ResponseWriter, r *http.Request) {
	body := parseTestBody(r.Body)
	apiKey := body.APIKey
	model := body.Model
	if st, err := h.repo.GetSettings(r.Context()); err == nil && st != nil {
		if apiKey == "" && st.GeminiAPIKey != nil {
			apiKey = *st.GeminiAPIKey
		}
		if model == "" {
			model = st.SelectedModel
		}
	}
	if apiKey == "" {
		apiKey = h.cfg.GeminiAPIKey
	}
	if model == "" {
		model = h.cfg.GeminiDefaultModel
	}
	if model == "" {
		model = "gemini-2.5-flash"
	}
	ok := h.ai != nil && h.ai.TestConnection(r.Context(), apiKey, model)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"success":   ok,
		"connected": ok,
		"provider":  "gemini",
		"model":     model,
	})
}
