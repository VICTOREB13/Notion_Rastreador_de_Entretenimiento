package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type AiSettingsRepo struct {
	db           *sql.DB
	defaultModel string
}

func NewAiSettingsRepo(db *sql.DB, defaultModel string) *AiSettingsRepo {
	return &AiSettingsRepo{db: db, defaultModel: defaultModel}
}

func (r *AiSettingsRepo) GetSettings(ctx context.Context) (*domain.AiSettings, error) {
	model := domain.NormalizeAIModel(r.defaultModel)
	if model == "" {
		model = "gemini-2.5-flash"
	}
	nowMs := time.Now().UTC().UnixMilli()
	_, err := r.db.ExecContext(ctx, `INSERT OR IGNORE INTO "ai_settings"
		("id","activeProvider","selectedModel","temperature","ollamaBaseUrl","createdAt","updatedAt")
		VALUES ('default','gemini',?,0.35,'http://localhost:11434',?,?)`,
		model, nowMs, nowMs)
	if err != nil {
		return nil, err
	}
	return r.readSettings(ctx)
}

func (r *AiSettingsRepo) UpdateSettings(ctx context.Context, in ports.AiSettingsUpdate) (*domain.AiSettings, error) {
	if _, err := r.GetSettings(ctx); err != nil {
		return nil, err
	}
	var sets []string
	var args []any
	if in.ActiveProvider != nil {
		sets = append(sets, `"activeProvider"=?`)
		args = append(args, *in.ActiveProvider)
	}
	if in.SelectedModel != nil {
		if norm := domain.NormalizeAIModel(*in.SelectedModel); norm != "" {
			sets = append(sets, `"selectedModel"=?`)
			args = append(args, norm)
		}
	}
	if in.Temperature != nil {
		sets = append(sets, `"temperature"=?`)
		args = append(args, *in.Temperature)
	}
	if in.GeminiAPIKey != nil {
		sets = append(sets, `"geminiApiKey"=?`)
		args = append(args, *in.GeminiAPIKey)
	}
	if in.DeepseekAPIKey != nil {
		sets = append(sets, `"deepseekApiKey"=?`)
		args = append(args, *in.DeepseekAPIKey)
	}
	if in.GroqAPIKey != nil {
		sets = append(sets, `"groqApiKey"=?`)
		args = append(args, *in.GroqAPIKey)
	}
	if in.OllamaBaseURL != nil {
		sets = append(sets, `"ollamaBaseUrl"=?`)
		args = append(args, *in.OllamaBaseURL)
	}
	if len(sets) > 0 {
		sets = append(sets, `"updatedAt"=?`)
		args = append(args, time.Now().UTC().UnixMilli(), "default")
		if _, err := r.db.ExecContext(ctx, `UPDATE "ai_settings" SET `+strings.Join(sets, ", ")+` WHERE "id"=?`, args...); err != nil {
			return nil, err
		}
	}
	return r.readSettings(ctx)
}

func (r *AiSettingsRepo) readSettings(ctx context.Context) (*domain.AiSettings, error) {
	var s domain.AiSettings
	var gKey, dKey, qKey, ollama sql.NullString
	var created, updated any
	err := r.db.QueryRowContext(ctx,
		`SELECT "id","activeProvider","geminiApiKey","deepseekApiKey","groqApiKey","ollamaBaseUrl","selectedModel","temperature","createdAt","updatedAt"
		 FROM "ai_settings" WHERE "id"='default'`).
		Scan(&s.ID, &s.ActiveProvider, &gKey, &dKey, &qKey, &ollama, &s.SelectedModel, &s.Temperature, &created, &updated)
	if err != nil {
		return nil, err
	}
	s.GeminiAPIKey = nullStrPtr(gKey)
	s.DeepseekAPIKey = nullStrPtr(dKey)
	s.GroqAPIKey = nullStrPtr(qKey)
	s.OllamaBaseURL = nullStrPtr(ollama)
	s.CreatedAt = scanTime(created)
	s.UpdatedAt = scanTime(updated)
	return &s, nil
}

type AiEnrichmentRepo struct{ db *sql.DB }

func NewAiEnrichmentRepo(db *sql.DB) *AiEnrichmentRepo { return &AiEnrichmentRepo{db: db} }

func scanEnrichment(s scanner) (domain.AiEnrichment, error) {
	var e domain.AiEnrichment
	var weeks sql.NullFloat64
	var rawResp sql.NullString
	var created, updated any
	err := s.Scan(&e.ID, &e.TargetType, &e.TargetID, &e.VibeTags, &e.PersonalizedPitch,
		&e.ThematicTropes, &weeks, &e.Provider, &e.ModelUsed, &rawResp, &created, &updated)
	if err != nil {
		return e, err
	}
	e.CompletionEstimateWeeks = nullFloatPtr(weeks)
	e.RawResponse = nullStrPtr(rawResp)
	e.CreatedAt = scanTime(created)
	e.UpdatedAt = scanTime(updated)
	return e, nil
}

func toParsedEnrichment(e domain.AiEnrichment) domain.AiEnrichmentResult {
	return domain.AiEnrichmentResult{
		VibeTags:                domain.ParseStringSlice(e.VibeTags),
		PersonalizedPitch:       e.PersonalizedPitch,
		ThematicTropes:          domain.ParseStringSlice(e.ThematicTropes),
		CompletionEstimateWeeks: e.CompletionEstimateWeeks,
		Provider:                e.Provider,
		ModelUsed:               e.ModelUsed,
		RawResponse:             e.RawResponse,
	}
}

func (r *AiEnrichmentRepo) FindByTarget(ctx context.Context, targetType, targetID string) (*domain.AiEnrichment, error) {
	row := r.db.QueryRowContext(ctx,
		`SELECT "id","targetType","targetId","vibeTags","personalizedPitch","thematicTropes","completionEstimateWeeks","provider","modelUsed","rawResponse","createdAt","updatedAt"
		 FROM "ai_enrichments" WHERE "targetType"=? AND "targetId"=? LIMIT 1`, targetType, targetID)
	e, err := scanEnrichment(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &e, nil
}

func (r *AiEnrichmentRepo) FindManyByTargets(ctx context.Context, targetType string, targetIDs []string) (map[string]domain.AiEnrichmentResult, error) {
	res := make(map[string]domain.AiEnrichmentResult)
	if len(targetIDs) == 0 {
		return res, nil
	}
	placeholders := make([]string, len(targetIDs))
	args := make([]any, 0, len(targetIDs)+1)
	args = append(args, targetType)
	for i, id := range targetIDs {
		placeholders[i] = "?"
		args = append(args, id)
	}
	rows, err := r.db.QueryContext(ctx,
		`SELECT "id","targetType","targetId","vibeTags","personalizedPitch","thematicTropes","completionEstimateWeeks","provider","modelUsed","rawResponse","createdAt","updatedAt"
		 FROM "ai_enrichments" WHERE "targetType"=? AND "targetId" IN (`+strings.Join(placeholders, ",")+`)`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		e, err := scanEnrichment(rows)
		if err != nil {
			return nil, err
		}
		res[e.TargetID] = toParsedEnrichment(e)
	}
	return res, rows.Err()
}

func (r *AiEnrichmentRepo) GetParsedEnrichment(ctx context.Context, targetType, targetID string) (*domain.AiEnrichmentResult, error) {
	e, err := r.FindByTarget(ctx, targetType, targetID)
	if err != nil || e == nil {
		return nil, err
	}
	parsed := toParsedEnrichment(*e)
	return &parsed, nil
}

func (r *AiEnrichmentRepo) ListTargetIDs(ctx context.Context, targetType string) (map[string]bool, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT "targetId" FROM "ai_enrichments" WHERE "targetType"=?`, targetType)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]bool)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}

func (r *AiEnrichmentRepo) Upsert(ctx context.Context, in ports.AiEnrichmentUpsert) (*domain.AiEnrichment, error) {
	nowMs := time.Now().UTC().UnixMilli()
	id := domain.NewID()
	provider := in.Provider
	if provider == "" {
		provider = "gemini"
	}
	_, err := r.db.ExecContext(ctx, `INSERT INTO "ai_enrichments"
		("id","targetType","targetId","vibeTags","personalizedPitch","thematicTropes","completionEstimateWeeks","provider","modelUsed","rawResponse","createdAt","updatedAt")
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
		ON CONFLICT("targetType","targetId") DO UPDATE SET
		"vibeTags"=excluded."vibeTags",
		"personalizedPitch"=excluded."personalizedPitch",
		"thematicTropes"=excluded."thematicTropes",
		"completionEstimateWeeks"=excluded."completionEstimateWeeks",
		"provider"=excluded."provider",
		"modelUsed"=excluded."modelUsed",
		"rawResponse"=excluded."rawResponse",
		"updatedAt"=excluded."updatedAt"`,
		id, in.TargetType, in.TargetID, in.VibeTags, in.PersonalizedPitch, in.ThematicTropes,
		toNullFloat(in.CompletionEstimateWeeks), provider, in.ModelUsed, toNullString(in.RawResponse),
		nowMs, nowMs)
	if err != nil {
		return nil, err
	}
	return r.FindByTarget(ctx, in.TargetType, in.TargetID)
}
