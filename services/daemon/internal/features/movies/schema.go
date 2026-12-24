package movies

import (
	"encoding/json"
	"errors"
	"io"
	"net/url"
	"strconv"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func parseListFilter(q url.Values) ports.MovieFilter {
	limit := 200
	if raw := q.Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil {
			if n < 1 {
				limit = 1
			} else if n > 500 {
				limit = 500
			} else {
				limit = n
			}
		}
	}
	offset := 0
	if raw := q.Get("offset"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n >= 0 {
			offset = n
		}
	}
	var year *int
	if raw := q.Get("year"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			year = &n
		}
	}
	all := strings.EqualFold(q.Get("all"), "true") || q.Get("all") == "1"
	return ports.MovieFilter{
		Status: strings.TrimSpace(q.Get("status")),
		Search: strings.TrimSpace(q.Get("search")),
		Year:   year,
		Limit:  limit,
		Offset: offset,
		All:    all,
	}
}

type enrichBody struct {
	MovieID string `json:"movieId"`
	Force   bool   `json:"force"`
	Model   string `json:"model"`
}

func parseEnrichBody(r io.Reader, requireMovieID bool) (enrichBody, error) {
	var body enrichBody
	if r != nil {
		raw, err := io.ReadAll(io.LimitReader(r, 1<<16))
		if err != nil {
			return body, err
		}
		if len(strings.TrimSpace(string(raw))) > 0 {
			if err := json.Unmarshal(raw, &body); err != nil {
				return body, errors.New("JSON inválido")
			}
		}
	}
	if requireMovieID && strings.TrimSpace(body.MovieID) == "" {
		return body, errors.New("movieId es obligatorio")
	}
	return body, nil
}
