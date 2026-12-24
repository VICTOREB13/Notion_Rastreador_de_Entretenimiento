package media

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const (
	maxCoverBytes = 10 * 1024 * 1024 // 10 MiB
	maxRedirects  = 5
)

type coverMeta struct {
	ContentType string  `json:"contentType"`
	ExpiryAt    *string `json:"expiryAt,omitempty"`
}

// LocalCoverCache almacena imágenes descargadas en COVERS_DIR usando hashes SHA-256 (sin path traversal).
type LocalCoverCache struct {
	dir         string
	httpClient  *http.Client
	enforceSSRF bool
}

func NewLocalCoverCache(dir string, httpClient *http.Client) *LocalCoverCache {
	if dir == "" {
		dir = "./data/covers"
	}
	enforceSSRF := false
	if httpClient == nil {
		httpClient = NewSafeHTTPClient(12 * time.Second)
		enforceSSRF = true
	}
	return &LocalCoverCache{dir: dir, httpClient: httpClient, enforceSSRF: enforceSSRF}
}

// NewSafeHTTPClient construye un http.Client protegido contra SSRF en DialContext y redirecciones.
func NewSafeHTTPClient(timeout time.Duration) *http.Client {
	dialer := &net.Dialer{Timeout: 5 * time.Second, KeepAlive: 30 * time.Second}
	transport := &http.Transport{
		Proxy: nil,
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return nil, fmt.Errorf("dirección inválida: %w", err)
			}
			ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
			if err != nil || len(ips) == 0 {
				return nil, errors.New("no se pudo resolver el host remoto")
			}
			for _, ipAddr := range ips {
				if isDisallowedIP(ipAddr.IP) {
					return nil, errors.New("host remoto bloqueado por política SSRF")
				}
			}
			return dialer.DialContext(ctx, network, net.JoinHostPort(ips[0].IP.String(), port))
		},
	}
	return &http.Client{
		Timeout:   timeout,
		Transport: transport,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= maxRedirects {
				return errors.New("demasiadas redirecciones")
			}
			return validateSchemeAndHost(req.URL, true)
		},
	}
}

func validateSchemeAndHost(u *url.URL, checkIP bool) error {
	if u == nil || (u.Scheme != "http" && u.Scheme != "https") {
		return errors.New("URL de portada inválida")
	}
	host := u.Hostname()
	if host == "" {
		return errors.New("host de portada vacío")
	}
	if checkIP {
		if ip := net.ParseIP(host); ip != nil && isDisallowedIP(ip) {
			return errors.New("IP de portada bloqueada por política SSRF")
		}
	}
	return nil
}

func isDisallowedIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	if ip4 := ip.To4(); ip4 != nil {
		ip = ip4
	}
	return ip.IsLoopback() ||
		ip.IsPrivate() ||
		ip.IsLinkLocalUnicast() ||
		ip.IsLinkLocalMulticast() ||
		ip.IsMulticast() ||
		ip.IsUnspecified()
}

func (c *LocalCoverCache) pathsFor(entity, id string) (dataPath, metaPath string) {
	sum := sha256.Sum256([]byte(strings.ToLower(entity) + ":" + id))
	key := hex.EncodeToString(sum[:])
	return filepath.Join(c.dir, key+".img"), filepath.Join(c.dir, key+".meta.json")
}

func (c *LocalCoverCache) Load(entity, id string) (*ports.CachedCover, error) {
	dataPath, metaPath := c.pathsFor(entity, id)
	data, err := os.ReadFile(dataPath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, err
	}
	meta := coverMeta{ContentType: http.DetectContentType(data)}
	if rawMeta, err := os.ReadFile(metaPath); err == nil {
		_ = json.Unmarshal(rawMeta, &meta)
	}
	return &ports.CachedCover{
		LocalPath:   dataPath,
		ContentType: meta.ContentType,
		Data:        data,
		ExpiryAt:    meta.ExpiryAt,
	}, nil
}

func (c *LocalCoverCache) FetchAndStore(ctx context.Context, entity, id, remoteURL string) (*ports.CachedCover, error) {
	parsed, err := url.Parse(remoteURL)
	if err != nil {
		return nil, errors.New("URL de portada inválida")
	}
	if err := validateSchemeAndHost(parsed, c.enforceSSRF); err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, remoteURL, nil)
	if err != nil {
		return nil, err
	}
	res, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("upstream cover status %d", res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, maxCoverBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 || len(data) > maxCoverBytes {
		return nil, errors.New("tamaño de imagen fuera de rango")
	}
	ct := strings.ToLower(strings.TrimSpace(strings.Split(res.Header.Get("Content-Type"), ";")[0]))
	if !strings.HasPrefix(ct, "image/") {
		ct = strings.ToLower(strings.TrimSpace(strings.Split(http.DetectContentType(data), ";")[0]))
	}
	if !strings.HasPrefix(ct, "image/") || ct == "image/svg+xml" {
		return nil, errors.New("tipo de contenido de imagen no permitido")
	}
	if err := os.MkdirAll(c.dir, 0o755); err != nil {
		return nil, err
	}
	expiry := extractSignedExpiry(parsed)
	dataPath, metaPath := c.pathsFor(entity, id)
	if err := writeAtomic(c.dir, dataPath, data); err != nil {
		return nil, err
	}
	metaBytes, _ := json.Marshal(coverMeta{ContentType: ct, ExpiryAt: expiry})
	if err := writeAtomic(c.dir, metaPath, metaBytes); err != nil {
		return nil, err
	}
	return &ports.CachedCover{
		LocalPath:   dataPath,
		ContentType: ct,
		Data:        data,
		ExpiryAt:    expiry,
	}, nil
}

func writeAtomic(dir, target string, data []byte) error {
	f, err := os.CreateTemp(dir, ".cover-*.tmp")
	if err != nil {
		return err
	}
	tmpName := f.Name()
	if _, err := f.Write(data); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpName)
		return err
	}
	if err := f.Chmod(0o644); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpName)
		return err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	if err := os.Rename(tmpName, target); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	return nil
}

func extractSignedExpiry(u *url.URL) *string {
	q := u.Query()
	amzDate := q.Get("X-Amz-Date")
	amzExpires := q.Get("X-Amz-Expires")
	if amzDate == "" || amzExpires == "" {
		return nil
	}
	start, err := time.Parse("20060102T150405Z", amzDate)
	if err != nil {
		return nil
	}
	secs, err := strconv.Atoi(amzExpires)
	if err != nil || secs <= 0 {
		return nil
	}
	exp := start.Add(time.Duration(secs) * time.Second).UTC().Format(time.RFC3339)
	return &exp
}
