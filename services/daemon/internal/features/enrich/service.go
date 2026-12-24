package enrich

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

// ErrNotFound identifica entidades inexistentes para mapear HTTP 404.
var ErrNotFound = errors.New("not found")

// EnrichOptions controla caché local y modelo opcional.
type EnrichOptions struct {
	Force bool   `json:"force"`
	Model string `json:"model"`
}

// EnrichedGameOutcome devuelve el juego resuelto y su enriquecimiento.
type EnrichedGameOutcome struct {
	Game       *domain.Game
	Enrichment *domain.AiEnrichmentResult
	Cached     bool
}

// EnrichedMovieOutcome devuelve la película resuelta y su enriquecimiento.
type EnrichedMovieOutcome struct {
	Movie      *domain.Movie
	Enrichment *domain.AiEnrichmentResult
	Cached     bool
}

// Service gestiona inferencia y caché local-only de IA (Notion nunca se modifica).
type Service struct {
	provider       ports.AIProvider
	games          ports.GameRepo
	movies         ports.MovieRepo
	enrichments    ports.AiEnrichmentRepo
	settings       ports.AiSettingsRepo
	broadcaster    ports.EventBroadcaster
	defaultAPIKey  string
	defaultModel   string
}

func NewService(
	provider ports.AIProvider,
	games ports.GameRepo,
	movies ports.MovieRepo,
	enrichments ports.AiEnrichmentRepo,
	settings ports.AiSettingsRepo,
	broadcaster ports.EventBroadcaster,
	defaultAPIKey, defaultModel string,
) *Service {
	if broadcaster == nil {
		broadcaster = ports.NopBroadcaster{}
	}
	return &Service{
		provider:      provider,
		games:         games,
		movies:        movies,
		enrichments:   enrichments,
		settings:      settings,
		broadcaster:   broadcaster,
		defaultAPIKey: defaultAPIKey,
		defaultModel:  defaultModel,
	}
}

func (s *Service) resolveSettings(ctx context.Context, modelOverride string) (apiKey, model string, temp float64) {
	apiKey = s.defaultAPIKey
	model = s.defaultModel
	if model == "" {
		model = "gemini-2.5-flash"
	}
	temp = 0.35
	if st, err := s.settings.GetSettings(ctx); err == nil && st != nil {
		if st.GeminiAPIKey != nil && *st.GeminiAPIKey != "" {
			apiKey = *st.GeminiAPIKey
		}
		if st.SelectedModel != "" {
			model = st.SelectedModel
		}
		temp = st.Temperature
	}
	if norm := domain.NormalizeAIModel(modelOverride); norm != "" {
		model = norm
	}
	return apiKey, model, temp
}

func (s *Service) GetEnrichment(ctx context.Context, targetType, targetID string) (*domain.AiEnrichmentResult, error) {
	return s.enrichments.GetParsedEnrichment(ctx, targetType, targetID)
}

func (s *Service) EnrichGame(ctx context.Context, idOrSlug string, opts EnrichOptions) (*EnrichedGameOutcome, error) {
	game, err := s.games.FindByID(ctx, idOrSlug)
	if err != nil {
		return nil, err
	}
	if game == nil {
		game, err = s.games.FindByCleanTitle(ctx, idOrSlug)
		if err != nil {
			return nil, err
		}
	}
	if game == nil {
		return nil, fmt.Errorf("%w: Videojuego con ID o slug '%s' no encontrado", ErrNotFound, idOrSlug)
	}
	if !opts.Force {
		if cached, _ := s.GetEnrichment(ctx, "GAME", game.ID); cached != nil {
			return &EnrichedGameOutcome{Game: game, Enrichment: cached, Cached: true}, nil
		}
	}
	apiKey, model, temp := s.resolveSettings(ctx, opts.Model)
	dur := fmt.Sprintf("Horas jugadas: %.1fh", game.PlaytimeForever)
	if game.HltbMain != nil {
		dur += fmt.Sprintf(", HLTB Historia Principal: %.1fh", *game.HltbMain)
	}
	if game.HltbCompletionist != nil {
		dur += fmt.Sprintf(", HLTB 100%% Completista: %.1fh", *game.HltbCompletionist)
	}
	result, err := s.provider.GenerateEnrichment(ctx, ports.AiPromptPayload{
		Title:              game.Title,
		Type:               "GAME",
		Genres:             domain.ParseStringSlice(game.Genres),
		PlaytimeOrDuration: dur,
		UserContext:        fmt.Sprintf("Estado en colección: %s, Plataforma: %s", game.Status, game.Platform),
	}, model, apiKey, temp)
	if err != nil {
		return nil, err
	}
	if err := s.saveEnrichment(ctx, "GAME", game.ID, model, result); err != nil {
		return nil, err
	}
	result.Provider = s.provider.ID()
	result.ModelUsed = model
	return &EnrichedGameOutcome{Game: game, Enrichment: result, Cached: false}, nil
}

func (s *Service) EnrichMovie(ctx context.Context, idOrSlug string, opts EnrichOptions) (*EnrichedMovieOutcome, error) {
	movie, err := s.movies.FindByID(ctx, idOrSlug)
	if err != nil {
		return nil, err
	}
	if movie == nil {
		movie, err = s.movies.FindByCleanTitle(ctx, idOrSlug)
		if err != nil {
			return nil, err
		}
	}
	if movie == nil {
		return nil, fmt.Errorf("%w: Película con ID o slug '%s' no encontrada", ErrNotFound, idOrSlug)
	}
	if !opts.Force {
		if cached, _ := s.GetEnrichment(ctx, "MOVIE", movie.ID); cached != nil {
			return &EnrichedMovieOutcome{Movie: movie, Enrichment: cached, Cached: true}, nil
		}
	}
	apiKey, model, temp := s.resolveSettings(ctx, opts.Model)
	overview := ""
	if movie.Overview != nil {
		overview = *movie.Overview
	}
	dur := ""
	if movie.Year != nil {
		dur = fmt.Sprintf("Año de estreno: %d", *movie.Year)
	}
	result, err := s.provider.GenerateEnrichment(ctx, ports.AiPromptPayload{
		Title:              movie.Title,
		Type:               "MOVIE",
		Overview:           overview,
		Genres:             domain.ParseStringSlice(movie.Genres),
		PlaytimeOrDuration: dur,
		UserContext:        fmt.Sprintf("Estado en colección: %s", movie.Status),
	}, model, apiKey, temp)
	if err != nil {
		return nil, err
	}
	if err := s.saveEnrichment(ctx, "MOVIE", movie.ID, model, result); err != nil {
		return nil, err
	}
	result.Provider = s.provider.ID()
	result.ModelUsed = model
	return &EnrichedMovieOutcome{Movie: movie, Enrichment: result, Cached: false}, nil
}

func (s *Service) saveEnrichment(ctx context.Context, targetType, targetID, model string, res *domain.AiEnrichmentResult) error {
	vibes, _ := json.Marshal(res.VibeTags)
	tropes, _ := json.Marshal(res.ThematicTropes)
	_, err := s.enrichments.Upsert(ctx, ports.AiEnrichmentUpsert{
		TargetType:              targetType,
		TargetID:                targetID,
		VibeTags:                string(vibes),
		PersonalizedPitch:       res.PersonalizedPitch,
		ThematicTropes:          string(tropes),
		CompletionEstimateWeeks: res.CompletionEstimateWeeks,
		Provider:                s.provider.ID(),
		ModelUsed:               model,
		RawResponse:             res.RawResponse,
	})
	return err
}
