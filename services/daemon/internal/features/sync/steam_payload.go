package sync

import (
	"context"
	"math"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

type updatePayload struct {
	props        map[string]any
	cover        map[string]any
	icon         map[string]any
	needsUpdate  bool
	roundedHours float64
	notionHours  float64
	hltbMain     *float64
	status       string
}

func buildUpdatePayload(
	ctx context.Context,
	page ports.NotionPageDelta,
	game ports.SteamOwnedGame,
	hours float64,
	localStatus string,
	hltb ports.HltbClient,
	rawg ports.RawgClient,
	wiki ports.WikipediaClient,
) updatePayload {
	props := page.Properties
	horasKey := firstKey(props, playtimeAliases...)
	steamKey := firstKey(props, steamIDAliases...)
	estadoKey := firstKey(props, statusAliases...)
	inicioKey := firstKey(props, startDateAliases...)
	culmKey := firstKey(props, gameDateAliases...)
	hltbMainKey := firstKey(props, hltbMainAliases...)
	hltbCompKey := firstKey(props, hltbCompAliases...)
	portadaKey := firstKey(props, coverAliases...)
	generosKey := firstKey(props, genreAliases...)
	linkKey := firstKey(props, linkAliases...)

	oldHours := 0.0
	if n := extractNumber(props, playtimeAliases...); n != nil {
		oldHours = math.Round(*n*10) / 10
	}
	rounded := math.Round(hours*10) / 10
	res := updatePayload{
		props:        make(map[string]any),
		roundedHours: rounded,
		notionHours:  math.Max(rounded, oldHours),
		status:       extractSelect(props, "", statusAliases...),
	}
	// En push Steam -> Notion solo subir horas; nunca bajar horas manuales mayores en Notion.
	if res.roundedHours > oldHours {
		res.props[horasKey] = map[string]any{"number": res.roundedHours}
		res.needsUpdate = true
	}
	oldSteam := extractNumber(props, steamIDAliases...)
	if game.AppID > 0 && (oldSteam == nil || int(*oldSteam) != game.AppID) {
		res.props[steamKey] = map[string]any{"number": game.AppID}
		res.needsUpdate = true
	}
	if hours > 0 && extractDate(props, false, startDateAliases...) == nil {
		res.props[inicioKey] = map[string]any{"date": map[string]any{"start": domain.FormatLocalDate(time.Now())}}
		res.needsUpdate = true
	}
	res.hltbMain = extractNumber(props, hltbMainAliases...)
	hltbComp := extractNumber(props, hltbCompAliases...)
	if (res.hltbMain == nil || hltbComp == nil) && hltb != nil {
		est, _ := hltb.SearchDuration(ctx, game.Name)
		if res.hltbMain == nil && est.MainHours != nil {
			res.props[hltbMainKey] = map[string]any{"number": *est.MainHours}
			res.hltbMain = est.MainHours
			res.needsUpdate = true
		}
		if hltbComp == nil && est.CompletionistHours != nil {
			res.props[hltbCompKey] = map[string]any{"number": *est.CompletionistHours}
			res.needsUpdate = true
		}
	}
	estadoProp := findProp(props, statusAliases...)
	statusVal := func(name string) map[string]any {
		if estadoProp != nil {
			if _, isSelect := estadoProp["select"]; isSelect {
				return map[string]any{"select": map[string]any{"name": name}}
			}
		}
		return map[string]any{"status": map[string]any{"name": name}}
	}
	normEstado := strings.ToLower(strings.TrimSpace(res.status))
	// No sobreescribir el estado ni la fecha de culminación si la página ya tiene un estado explícito.
	if res.hltbMain != nil && *res.hltbMain > 0 && hours >= *res.hltbMain && normEstado == "" {
		res.props[estadoKey] = statusVal("Jugado")
		res.status = "Jugado"
		if extractDate(props, true, gameDateAliases...) == nil {
			res.props[culmKey] = map[string]any{"date": map[string]any{"start": domain.FormatLocalDate(time.Now())}}
		}
		res.needsUpdate = true
	} else if localStatus == "Jugando" && (normEstado == "" || normEstado == "por jugar") {
		res.props[estadoKey] = statusVal("Jugando")
		res.status = "Jugando"
		res.needsUpdate = true
	}
	if !hasCover(page) && rawg != nil {
		if match, _ := rawg.SearchGame(ctx, game.Name); match != nil {
			if match.BackgroundImage != "" {
				res.props[portadaKey] = map[string]any{
					"files": []map[string]any{{"type": "external", "name": "Cover", "external": map[string]any{"url": match.BackgroundImage}}},
				}
				res.cover = map[string]any{"type": "external", "external": map[string]any{"url": match.BackgroundImage}}
				res.icon = map[string]any{"type": "external", "external": map[string]any{"url": match.BackgroundImage}}
				res.needsUpdate = true
			}
			if !hasGenres(props) && len(match.Genres) > 0 {
				gProp := findProp(props, genreAliases...)
				if gProp != nil {
					if _, isSelect := gProp["select"]; isSelect {
						res.props[generosKey] = map[string]any{"select": map[string]any{"name": match.Genres[0]}}
					} else {
						res.props[generosKey] = map[string]any{"multi_select": multiSelect(match.Genres)}
					}
				} else {
					res.props[generosKey] = map[string]any{"multi_select": multiSelect(match.Genres)}
				}
				res.needsUpdate = true
			}
		}
	}
	if extractURL(props, linkAliases...) == nil && wiki != nil {
		if link, _ := wiki.SearchGameWikiURL(ctx, game.Name); link != "" {
			res.props[linkKey] = map[string]any{"url": link}
			res.needsUpdate = true
		}
	}
	return res
}

func firstKey(props map[string]any, aliases ...string) string {
	if k := findPropKey(props, aliases...); k != "" {
		return k
	}
	return aliases[0]
}

func multiSelect(names []string) []map[string]any {
	out := make([]map[string]any, 0, len(names))
	for _, n := range names {
		out = append(out, map[string]any{"name": n})
	}
	return out
}

func buildCreatePayload(game ports.SteamOwnedGame, hours float64, rawg *ports.RawgGameMatch, hltb ports.HltbEstimate, wikiURL, localStatus string) (props, cover, icon map[string]any, status string, rounded float64) {
	rounded = math.Round(hours*10) / 10
	// Sin evidencia de culminación, nunca crear juegos nuevos de Steam >1h directamente como "Jugado".
	status = "Por Jugar"
	if localStatus == "Jugando" || hours > 0 {
		status = "Jugando"
	}
	props = map[string]any{
		"Título":        map[string]any{"title": []map[string]any{{"text": map[string]any{"content": game.Name}}}},
		"Horas Jugadas": map[string]any{"number": rounded},
		"Plataforma":    map[string]any{"select": map[string]any{"name": "PC"}},
		"Estado":        map[string]any{"status": map[string]any{"name": status}},
	}
	if game.AppID > 0 {
		props["Steam ID"] = map[string]any{"number": game.AppID}
	}
	if hours > 0 {
		props["Fecha de Inicio"] = map[string]any{"date": map[string]any{"start": domain.FormatLocalDate(time.Now())}}
	}
	if hltb.MainHours != nil {
		props["HLTB Principal"] = map[string]any{"number": *hltb.MainHours}
	}
	if hltb.CompletionistHours != nil {
		props["HLTB Completista"] = map[string]any{"number": *hltb.CompletionistHours}
	}
	if rawg != nil {
		if rawg.BackgroundImage != "" {
			props["Portada"] = map[string]any{"files": []map[string]any{{"type": "external", "name": "Cover", "external": map[string]any{"url": rawg.BackgroundImage}}}}
			cover = map[string]any{"type": "external", "external": map[string]any{"url": rawg.BackgroundImage}}
			icon = map[string]any{"type": "external", "external": map[string]any{"url": rawg.BackgroundImage}}
		}
		if len(rawg.Genres) > 0 {
			props["Géneros"] = map[string]any{"multi_select": multiSelect(rawg.Genres)}
		}
	}
	if wikiURL != "" {
		props["Link"] = map[string]any{"url": wikiURL}
	}
	return props, cover, icon, status, rounded
}
