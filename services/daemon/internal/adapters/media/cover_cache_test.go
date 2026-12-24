package media

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestCoverCache_SSRFAndValidation(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	safeCache := NewLocalCoverCache(dir, nil)

	// 1. SSRF blocks loopback, RFC1918, metadata link-local, unspecified, multicast, IPv6 loopback/link-local
	blocked := []string{
		"http://example.com/plain.png",
		"http://127.0.0.1/secret.png",
		"http://[::1]/secret.png",
		"https://10.0.0.1/internal.png",
		"https://172.16.0.5/internal.png",
		"https://192.168.1.1/router.png",
		"https://100.64.0.1/cgnat.png",
		"https://198.18.0.1/bench.png",
		"https://255.255.255.255/bcast.png",
		"https://169.254.169.254/latest/meta-data/",
		"https://[fe80::1]/meta.png",
		"https://0.0.0.0/local.png",
		"https://224.0.0.1/multi.png",
		"file:///etc/passwd",
	}
	for _, u := range blocked {
		if _, err := safeCache.FetchAndStore(ctx, "games", "g1", u); err == nil {
			t.Errorf("expected SSRF block for %s", u)
		}
	}

	// Redirect to loopback must be blocked by default safe client CheckRedirect
	redir := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "http://127.0.0.1/secret.png", http.StatusFound)
	}))
	defer redir.Close()
	safeClient := NewSafeHTTPClient(2 * time.Second)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "http://127.0.0.1:1/x", nil)
	if _, err := safeClient.Do(req); err == nil {
		t.Fatal("expected DialContext SSRF block on loopback")
	}
	redirReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://10.0.0.1/secret.png", nil)
	if err := safeClient.CheckRedirect(redirReq, []*http.Request{req}); err == nil {
		t.Fatal("expected CheckRedirect SSRF block on private IP")
	}
	plainRedirReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, "http://example.com/secret.png", nil)
	if err := safeClient.CheckRedirect(plainRedirReq, []*http.Request{req}); err == nil {
		t.Fatal("expected CheckRedirect block on plain HTTP")
	}

	// 2. Content validation: reject non-image, SVG inline, and >10 MiB payloads
	png := []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/text":
			w.Header().Set("Content-Type", "text/plain")
			_, _ = w.Write([]byte("not an image"))
		case "/svg":
			w.Header().Set("Content-Type", "image/svg+xml")
			_, _ = w.Write([]byte(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`))
		case "/big":
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(bytes.Repeat([]byte{0x41}, maxCoverBytes+64))
		case "/ok":
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(png)
		}
	}))
	defer srv.Close()

	testCache := NewLocalCoverCache(dir, srv.Client())
	for _, tc := range []struct{ path, wantSub string }{
		{"/text", "no permitido"},
		{"/svg", "no permitido"},
		{"/big", "fuera de rango"},
	} {
		_, err := testCache.FetchAndStore(ctx, "games", "bad", srv.URL+tc.path)
		if err == nil || !strings.Contains(err.Error(), tc.wantSub) {
			t.Errorf("expected rejection %q for %s, got %v", tc.wantSub, tc.path, err)
		}
	}

	// 3. Atomic store via CreateTemp leaves zero leftover .tmp files
	stored, err := testCache.FetchAndStore(ctx, "games", "good-id", srv.URL+"/ok")
	if err != nil {
		t.Fatalf("expected success for valid png: %v", err)
	}
	if !bytes.Equal(stored.Data, png) || stored.ContentType != "image/png" {
		t.Fatalf("unexpected stored cover: %+v", stored)
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		if strings.HasSuffix(e.Name(), ".tmp") || strings.Contains(filepath.Base(e.Name()), "good-id") {
			t.Fatalf("unexpected temp or unhashed filename in cache dir: %s", e.Name())
		}
	}
}
