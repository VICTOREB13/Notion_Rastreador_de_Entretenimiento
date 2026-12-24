package enrich

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func (s *Service) EnrichBatch(ctx context.Context, req BatchRequest) (*BatchResult, error) {
	candidates, err := s.selectBatchCandidates(ctx, req)
	if err != nil {
		return nil, err
	}
	out := &BatchResult{
		TotalPending: len(candidates),
		Processed:    len(candidates),
		Details:      make([]BatchItemDetail, 0, len(candidates)),
	}
	for i, item := range candidates {
		var runErr error
		if item.kind == "GAME" {
			_, runErr = s.EnrichGame(ctx, item.id, EnrichOptions{Force: req.Force, Model: req.Model})
		} else {
			_, runErr = s.EnrichMovie(ctx, item.id, EnrichOptions{Force: req.Force, Model: req.Model})
		}
		if runErr != nil {
			slog.Error("enrich_batch_item_failed", "id", item.id, "type", item.kind, "error", runErr)
			safeMsg := "Error al procesar enriquecimiento IA."
			out.Errors++
			out.Details = append(out.Details, BatchItemDetail{
				ID: item.id, Title: item.title, Type: item.kind, Success: false, Error: safeMsg,
			})
			s.broadcaster.Publish("enrichment_progress", map[string]any{
				"processed": i + 1, "total": len(candidates), "currentTitle": item.title,
				"type": item.kind, "status": "error", "error": safeMsg,
			})
		} else {
			out.Success++
			out.Details = append(out.Details, BatchItemDetail{
				ID: item.id, Title: item.title, Type: item.kind, Success: true,
			})
			s.broadcaster.Publish("enrichment_progress", map[string]any{
				"processed": i + 1, "total": len(candidates), "currentTitle": item.title,
				"type": item.kind, "status": "success",
			})
		}
		if req.DelayMs > 0 && i < len(candidates)-1 {
			timer := time.NewTimer(time.Duration(req.DelayMs) * time.Millisecond)
			select {
			case <-timer.C:
			case <-ctx.Done():
				timer.Stop()
				return out, ctx.Err()
			}
		}
	}
	if out.Success > 0 {
		s.broadcaster.Publish("catalog_updated", map[string]any{"entity": "all", "action": "batch_enrich"})
	}
	return out, nil
}

type candidate struct {
	id    string
	title string
	kind  string
}

func (s *Service) selectBatchCandidates(ctx context.Context, req BatchRequest) ([]candidate, error) {
	enrichedGames, enrichedMovies := map[string]bool{}, map[string]bool{}
	var err error
	if !req.Force {
		if enrichedGames, err = s.enrichments.ListTargetIDs(ctx, "GAME"); err != nil {
			return nil, err
		}
		if enrichedMovies, err = s.enrichments.ListTargetIDs(ctx, "MOVIE"); err != nil {
			return nil, err
		}
	}
	allGames, _, err := s.games.List(ctx, ports.GameFilter{All: true})
	if err != nil {
		return nil, err
	}
	allMovies, _, err := s.movies.List(ctx, ports.MovieFilter{Limit: 10000})
	if err != nil {
		return nil, err
	}
	filterGames := make([]candidate, 0)
	for _, g := range allGames {
		if req.Force || !enrichedGames[g.ID] {
			filterGames = append(filterGames, candidate{g.ID, g.Title, "GAME"})
		}
	}
	filterMovies := make([]candidate, 0)
	for _, m := range allMovies {
		if req.Force || !enrichedMovies[m.ID] {
			filterMovies = append(filterMovies, candidate{m.ID, m.Title, "MOVIE"})
		}
	}
	out := make([]candidate, 0, req.Limit)
	switch strings.ToUpper(req.TargetType) {
	case "GAME":
		return takeCandidates(filterGames, req.Limit), nil
	case "MOVIE":
		return takeCandidates(filterMovies, req.Limit), nil
	default:
		half := (req.Limit + 1) / 2
		out = append(out, takeCandidates(filterGames, half)...)
		rem := req.Limit - len(out)
		if rem > 0 {
			out = append(out, takeCandidates(filterMovies, rem)...)
		}
		if rem = req.Limit - len(out); rem > 0 && len(filterGames) > half {
			out = append(out, takeCandidates(filterGames[half:], rem)...)
		}
		return out, nil
	}
}

func takeCandidates(src []candidate, n int) []candidate {
	if n <= 0 {
		return nil
	}
	if len(src) <= n {
		return src
	}
	return src[:n]
}
