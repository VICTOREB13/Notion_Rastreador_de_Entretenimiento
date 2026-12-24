package ports

// EventBroadcaster publica notificaciones en tiempo real hacia clientes SSE.
type EventBroadcaster interface {
	Publish(event string, payload any)
}

// NopBroadcaster implementa EventBroadcaster sin efectos secundarios para tests.
type NopBroadcaster struct{}

func (NopBroadcaster) Publish(string, any) {}
