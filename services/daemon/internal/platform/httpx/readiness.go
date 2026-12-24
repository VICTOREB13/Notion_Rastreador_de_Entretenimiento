package httpx

import (
	"context"
	"net/http"
	"strings"
	"sync/atomic"
	"time"
)

// SchemaChecker verifica que el esquema SQLite esté operativo.
type SchemaChecker func(ctx context.Context) bool

// ReadinessGate coordina la disponibilidad de SQLite durante el arranque resiliente.
type ReadinessGate struct {
	ready     atomic.Bool
	startedAt time.Time
	checker   SchemaChecker
}

func NewReadinessGate(checker SchemaChecker) *ReadinessGate {
	return &ReadinessGate{
		startedAt: time.Now(),
		checker:   checker,
	}
}

func (g *ReadinessGate) SetReady(ready bool) {
	g.ready.Store(ready)
}

func (g *ReadinessGate) IsReady() bool {
	return g.ready.Load()
}

func (g *ReadinessGate) UptimeSeconds() float64 {
	return time.Since(g.startedAt).Seconds()
}

// Healthz responde 200 cuando SQLite está listo o 503 waiting_for_db en caso contrario.
func (g *ReadinessGate) Healthz(w http.ResponseWriter, r *http.Request) {
	ts := time.Now().UTC().Format(time.RFC3339Nano)
	uptime := g.UptimeSeconds()
	if !g.IsReady() {
		WriteJSON(w, http.StatusServiceUnavailable, map[string]any{
			"status":    "waiting_for_db",
			"dbReady":   false,
			"timestamp": ts,
			"uptime":    uptime,
		})
		return
	}
	if g.checker != nil {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		ok := g.checker(ctx)
		cancel()
		if !ok {
			WriteJSON(w, http.StatusServiceUnavailable, map[string]any{
				"status":    "waiting_for_db",
				"dbReady":   false,
				"timestamp": ts,
				"uptime":    uptime,
			})
			return
		}
	}
	WriteJSON(w, http.StatusOK, map[string]any{
		"status":    "ok",
		"dbReady":   true,
		"timestamp": ts,
		"uptime":    uptime,
	})
}

// RequireReady bloquea /api/* con 503 mientras SQLite no haya completado su inicialización.
func (g *ReadinessGate) RequireReady(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if (r.URL.Path == "/api" || strings.HasPrefix(r.URL.Path, "/api/")) && !g.IsReady() {
			WriteJSON(w, http.StatusServiceUnavailable, map[string]any{
				"success": false,
				"status":  "waiting_for_db",
				"error":   "Base de datos SQLite iniciándose, reintente en unos segundos.",
			})
			return
		}
		next.ServeHTTP(w, r)
	})
}
