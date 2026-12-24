package events

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

type sseMessage struct {
	event string
	data  string
}

// Hub implementa ports.EventBroadcaster y sirve el stream SSE GET /api/events.
type Hub struct {
	mu                sync.RWMutex
	clients           map[string]chan sseMessage
	heartbeatInterval time.Duration
}

func NewHub(heartbeatInterval time.Duration) *Hub {
	if heartbeatInterval <= 0 {
		heartbeatInterval = 10 * time.Second
	}
	return &Hub{
		clients:           make(map[string]chan sseMessage),
		heartbeatInterval: heartbeatInterval,
	}
}

// Publish difunde un evento JSON a todos los clientes SSE activos sin bloquear.
func (h *Hub) Publish(event string, payload any) {
	if payload == nil {
		payload = map[string]any{}
	}
	encoded, err := json.Marshal(payload)
	if err != nil {
		encoded = []byte("{}")
	}
	msg := sseMessage{event: event, data: string(encoded)}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, ch := range h.clients {
		select {
		case ch <- msg:
		default:
			// Cliente lento: descartar frame para proteger la concurrencia global.
		}
	}
}

func (h *Hub) ConnectedCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients)
}

func (h *Hub) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/events", h.Stream)
}

func (h *Hub) Stream(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	id := randomClientID()
	ch := make(chan sseMessage, 16)
	h.mu.Lock()
	h.clients[id] = ch
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		delete(h.clients, id)
		h.mu.Unlock()
	}()

	hello, _ := json.Marshal(map[string]any{
		"status":    "connected",
		"clientId":  id,
		"timestamp": time.Now().UTC().Format(time.RFC3339Nano),
	})
	_, _ = fmt.Fprintf(w, "event: connected\ndata: %s\n\n", hello)
	flusher.Flush()

	ticker := time.NewTicker(h.heartbeatInterval)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case msg := <-ch:
			_, err := fmt.Fprintf(w, "event: %s\ndata: %s\n\n", msg.event, msg.data)
			if err != nil {
				return
			}
			flusher.Flush()
		case <-ticker.C:
			ping, _ := json.Marshal(map[string]any{
				"timestamp": time.Now().UTC().Format(time.RFC3339Nano),
			})
			_, err := fmt.Fprintf(w, "event: ping\ndata: %s\n\n", ping)
			if err != nil {
				return
			}
			flusher.Flush()
		}
	}
}

func randomClientID() string {
	var b [4]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
