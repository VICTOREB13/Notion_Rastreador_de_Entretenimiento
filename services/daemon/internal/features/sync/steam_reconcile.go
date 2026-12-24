package sync

import (
	"context"
	"math"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"
	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

func (s *SteamPushService) reconcileUnchangedMatch(
	ctx context.Context,
	matched ports.NotionPageDelta,
	g ports.SteamOwnedGame,
	upd updatePayload,
	local *domain.Game,
) {
	needsLocal := local == nil ||
		(g.AppID > 0 && (local.SteamAppID == nil || *local.SteamAppID == 0)) ||
		local.NotionPageID != matched.ID ||
		math.Round(local.PlaytimeNotion*10) != math.Round(upd.roundedHours*10)
	if !needsLocal {
		return
	}
	title := extractTitle(matched.Properties)
	if title == "" {
		title = g.Name
	}
	editedAt, err := time.Parse(time.RFC3339Nano, matched.LastEditedTime)
	if err != nil {
		editedAt = currentMinuteFloor()
	}
	var sid *int
	if g.AppID > 0 {
		v := g.AppID
		sid = &v
	} else if local != nil {
		sid = local.SteamAppID
	}
	pf := upd.roundedHours
	platform := "PC"
	status := upd.status
	if local != nil {
		if local.PlaytimeForever > pf {
			pf = local.PlaytimeForever
		}
		if local.Platform != "" {
			platform = local.Platform
		}
		if status == "" {
			status = local.Status
		}
	}
	if status == "" {
		status = "Por Jugar"
	}
	_, _ = s.games.Upsert(ctx, ports.GameUpsert{
		NotionPageID: matched.ID, Title: title, CleanTitle: domain.CleanGameTitle(title),
		SteamAppID: sid, PlaytimeForever: pf, HasPlaytime: true,
		PlaytimeNotion: upd.roundedHours, HasPlaytimeNotion: true, HltbMain: upd.hltbMain,
		Status: status, Platform: platform, LastSyncAt: &editedAt,
	})
}
