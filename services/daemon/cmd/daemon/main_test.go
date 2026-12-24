package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestProbeHealthz(t *testing.T) {
	t.Run("returns 0 on HTTP 200", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
		}))
		defer srv.Close()

		if got := probeHealthz(srv.URL); got != 0 {
			t.Fatalf("expected exit code 0, got %d", got)
		}
	})

	t.Run("returns 1 on HTTP 503", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusServiceUnavailable)
		}))
		defer srv.Close()

		if got := probeHealthz(srv.URL); got != 1 {
			t.Fatalf("expected exit code 1, got %d", got)
		}
	})

	t.Run("returns 1 when server is unreachable", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
		}))
		endpoint := srv.URL
		srv.Close()

		if got := probeHealthz(endpoint); got != 1 {
			t.Fatalf("expected exit code 1, got %d", got)
		}
	})
}

func TestHealthzEndpoint(t *testing.T) {
	cases := []struct {
		name string
		port string
		want string
	}{
		{name: "empty defaults to 3001", port: "", want: "http://127.0.0.1:3001/healthz"},
		{name: "invalid defaults to 3001", port: "abc", want: "http://127.0.0.1:3001/healthz"},
		{name: "zero defaults to 3001", port: "0", want: "http://127.0.0.1:3001/healthz"},
		{name: "negative defaults to 3001", port: "-10", want: "http://127.0.0.1:3001/healthz"},
		{name: "valid custom port", port: "4005", want: "http://127.0.0.1:4005/healthz"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("PORT", tc.port)
			if got := healthzEndpoint(); got != tc.want {
				t.Fatalf("expected %q, got %q", tc.want, got)
			}
		})
	}
}
