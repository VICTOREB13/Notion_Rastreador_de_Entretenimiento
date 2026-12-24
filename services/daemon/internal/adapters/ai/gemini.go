package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// GeminiClient invoca la API REST de Google Gemini sin SDKs pesados.
type GeminiClient struct {
	apiKey       string
	defaultModel string
	baseURL      string
	httpClient   *http.Client
}

func NewGeminiClient(apiKey, defaultModel string, httpClient *http.Client) *GeminiClient {
	if defaultModel == "" {
		defaultModel = "gemini-2.5-flash"
	}
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 30 * time.Second}
	}
	return &GeminiClient{
		apiKey:       apiKey,
		defaultModel: domain.NormalizeAIModel(defaultModel),
		baseURL:      "https://generativelanguage.googleapis.com/v1beta",
		httpClient:   httpClient,
	}
}

func (c *GeminiClient) WithBaseURL(baseURL string) *GeminiClient {
	c.baseURL = strings.TrimRight(baseURL, "/")
	return c
}

func (c *GeminiClient) ID() string           { return "gemini" }
func (c *GeminiClient) DefaultModel() string { return c.defaultModel }

func buildPrompt(p ports.AiPromptPayload) string {
	isGame := strings.EqualFold(p.Type, "GAME")
	kind := "largometraje / película"
	weeksHint := "Para películas, debe ser null o 0."
	if isGame {
		kind = "videojuego"
		weeksHint = "Calculado en base a su duración."
	}
	genres := "No especificados"
	if len(p.Genres) > 0 {
		genres = strings.Join(p.Genres, ", ")
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Eres el curador personal de entretenimiento de Victor. Analiza este %s y genera un enriquecimiento contextual sobrio y analítico.\n\n", kind)
	fmt.Fprintf(&b, "Título: %s\nTipo: %s\nGéneros: %s\n", p.Title, p.Type, genres)
	if p.Overview != "" {
		ov := p.Overview
		if len(ov) > 2000 {
			ov = ov[:2000] + "..."
		}
		fmt.Fprintf(&b, "Sinopsis / Descripción: %s\n", ov)
	}
	if p.PlaytimeOrDuration != "" {
		fmt.Fprintf(&b, "Detalles de duración / HLTB: %s\n", p.PlaytimeOrDuration)
	}
	if p.UserContext != "" {
		fmt.Fprintf(&b, "Contexto del usuario: %s\n", p.UserContext)
	}
	b.WriteString("\nInstrucciones:\n")
	b.WriteString("1. vibeTags: 3 a 4 etiquetas concisas de ambientación en español.\n")
	b.WriteString("2. personalizedPitch: Máximo 2 frases sobrias y analíticas sin clichés publicitarios.\n")
	b.WriteString("3. thematicTropes: 3 a 5 tropos narrativos, mecánicas o estéticas destacadas.\n")
	fmt.Fprintf(&b, "4. completionEstimateWeeks: Semanas estimadas a 5-7h semanales. %s\n", weeksHint)
	return b.String()
}

func (c *GeminiClient) callGenerate(ctx context.Context, model, apiKey string, reqBody map[string]any) (string, error) {
	key := strings.TrimSpace(apiKey)
	if key == "" {
		key = strings.TrimSpace(c.apiKey)
	}
	if key == "" {
		return "", errors.New("GEMINI_API_KEY no configurada. Configure la clave en .env o en /api/settings/ai")
	}
	m := domain.NormalizeAIModel(model)
	if m == "" {
		m = c.defaultModel
	}
	raw, err := json.Marshal(reqBody)
	if err != nil {
		return "", err
	}
	endpoint := fmt.Sprintf("%s/models/%s:generateContent", c.baseURL, url.PathEscape(m))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", key)

	res, err := c.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(res.Body)
	if err != nil {
		return "", err
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return "", fmt.Errorf("gemini API error (%d): %s", res.StatusCode, string(body))
	}
	var parsed struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return "", errors.New("respuesta vacía de Gemini")
	}
	return strings.TrimSpace(parsed.Candidates[0].Content.Parts[0].Text), nil
}

func (c *GeminiClient) GenerateEnrichment(ctx context.Context, payload ports.AiPromptPayload, modelOverride, apiKeyOverride string, temperature float64) (*domain.AiEnrichmentResult, error) {
	if temperature < 0 || temperature > 2 {
		temperature = 0.35
	}
	reqBody := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]string{{"text": buildPrompt(payload)}}},
		},
		"generationConfig": map[string]any{
			"temperature":      temperature,
			"responseMimeType": "application/json",
			"responseSchema": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"vibeTags":                map[string]any{"type": "ARRAY", "items": map[string]any{"type": "STRING"}},
					"personalizedPitch":       map[string]any{"type": "STRING"},
					"thematicTropes":          map[string]any{"type": "ARRAY", "items": map[string]any{"type": "STRING"}},
					"completionEstimateWeeks": map[string]any{"type": "NUMBER"},
				},
				"required": []string{"vibeTags", "personalizedPitch", "thematicTropes"},
			},
		},
	}
	rawText, err := c.callGenerate(ctx, modelOverride, apiKeyOverride, reqBody)
	if err != nil {
		return nil, err
	}
	return ParseEnrichmentJSON(rawText)
}

func (c *GeminiClient) TestConnection(ctx context.Context, apiKeyOverride, modelOverride string) bool {
	reqBody := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]string{{"text": "Responde únicamente con la palabra OK."}}},
		},
	}
	text, err := c.callGenerate(ctx, modelOverride, apiKeyOverride, reqBody)
	return err == nil && len(text) > 0
}

// ParseEnrichmentJSON extrae el JSON estructurado tolerando fences Markdown.
func ParseEnrichmentJSON(rawText string) (*domain.AiEnrichmentResult, error) {
	cleaned := strings.TrimSpace(rawText)
	if strings.HasPrefix(cleaned, "```") {
		cleaned = strings.TrimPrefix(cleaned, "```json")
		cleaned = strings.TrimPrefix(cleaned, "```")
		cleaned = strings.TrimSuffix(strings.TrimSpace(cleaned), "```")
		cleaned = strings.TrimSpace(cleaned)
	}
	var obj struct {
		VibeTags                []string `json:"vibeTags"`
		PersonalizedPitch       string   `json:"personalizedPitch"`
		ThematicTropes          []string `json:"thematicTropes"`
		CompletionEstimateWeeks *float64 `json:"completionEstimateWeeks"`
	}
	if err := json.Unmarshal([]byte(cleaned), &obj); err != nil {
		start := strings.IndexByte(rawText, '{')
		end := strings.LastIndexByte(rawText, '}')
		if start < 0 || end <= start {
			return nil, fmt.Errorf("respuesta inválida de Gemini: no es JSON válido")
		}
		if err2 := json.Unmarshal([]byte(rawText[start:end+1]), &obj); err2 != nil {
			return nil, fmt.Errorf("respuesta inválida de Gemini: no es JSON válido")
		}
	}
	if obj.VibeTags == nil {
		obj.VibeTags = []string{}
	}
	if obj.ThematicTropes == nil {
		obj.ThematicTropes = []string{}
	}
	rawCopy := rawText
	return &domain.AiEnrichmentResult{
		VibeTags:                obj.VibeTags,
		PersonalizedPitch:       strings.TrimSpace(obj.PersonalizedPitch),
		ThematicTropes:          obj.ThematicTropes,
		CompletionEstimateWeeks: obj.CompletionEstimateWeeks,
		RawResponse:             &rawCopy,
	}, nil
}
