package settings

import (
	"encoding/json"
	"errors"
	"io"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

var availableProviders = []map[string]string{
	{"id": "gemini", "label": "Google Gemini", "defaultModel": "gemini-2.5-flash"},
	{"id": "deepseek", "label": "DeepSeek API", "defaultModel": "deepseek-chat"},
	{"id": "groq", "label": "Groq LPU", "defaultModel": "llama-3.3-70b-versatile"},
	{"id": "ollama", "label": "Ollama Local", "defaultModel": "llama3.2:latest"},
}

func parseUpdateBody(r io.Reader) (ports.AiSettingsUpdate, error) {
	var in ports.AiSettingsUpdate
	if r == nil {
		return in, nil
	}
	body, err := io.ReadAll(io.LimitReader(r, 1<<16))
	if err != nil {
		return in, err
	}
	if len(strings.TrimSpace(string(body))) == 0 {
		return in, nil
	}
	if err := json.Unmarshal(body, &in); err != nil {
		return in, errors.New("JSON inválido")
	}
	if in.ActiveProvider != nil {
		switch *in.ActiveProvider {
		case "gemini", "deepseek", "groq", "ollama":
		default:
			return in, errors.New("activeProvider inválido")
		}
	}
	if in.Temperature != nil && (*in.Temperature < 0 || *in.Temperature > 2) {
		return in, errors.New("temperature debe estar entre 0 y 2")
	}
	return in, nil
}

type testConnectionBody struct {
	APIKey string `json:"apiKey"`
	Model  string `json:"model"`
}

func parseTestBody(r io.Reader) testConnectionBody {
	var out testConnectionBody
	if r == nil {
		return out
	}
	_ = json.NewDecoder(io.LimitReader(r, 1<<16)).Decode(&out)
	return out
}
