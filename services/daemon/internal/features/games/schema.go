package games

import (
	"encoding/json"
	"io"
	"net/url"
	"strconv"
	"strings"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func parseListFilter(q url.Values) ports.GameFilter {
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
	all := strings.EqualFold(q.Get("all"), "true") || q.Get("all") == "1"
	return ports.GameFilter{
		Status: strings.TrimSpace(q.Get("status")),
		Search: strings.TrimSpace(q.Get("search")),
		Limit:  limit,
		Offset: offset,
		All:    all,
	}
}

type syncBody struct {
	ForceFullSync bool `json:"forceFullSync"`
}

func parseSyncBody(r io.Reader) syncBody {
	var body syncBody
	if r == nil {
		return body
	}
	_ = json.NewDecoder(io.LimitReader(r, 1<<16)).Decode(&body)
	return body
}

type enrichBody struct {
	Force bool   `json:"force"`
	Model string `json:"model"`
}

func parseEnrichBody(r io.Reader) enrichBody {
	var body enrichBody
	if r == nil {
		return body
	}
	_ = json.NewDecoder(io.LimitReader(r, 1<<16)).Decode(&body)
	return body
}
