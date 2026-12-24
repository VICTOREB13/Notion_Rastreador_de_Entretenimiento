package media

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/ports"
)

const maxCoverBytes = 10 * 1024 * 1024 // 10 MiB

type coverMeta struct {
	ContentType string  `json:"contentType"`
	ExpiryAt    *string `json:"expiryAt,omitempty"`
}

// LocalCoverCache almacena imágenes descargadas en COVERS_DIR usando hashes SHA-256 (sin path traversal).
type LocalCoverCache struct {
	dir        string
	httpClient *http.Client
}

func NewLocalCoverCache(dir string, httpClient *http.Client) *LocalCoverCache {
	if dir == "" {
		dir = "./data/covers"
	}
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 12 * time.Second}
	}
	return &LocalCoverCache{dir: dir, httpClient: httpClient}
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
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return nil, errors.New("URL de portada inválida")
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
	ct := strings.TrimSpace(strings.Split(res.Header.Get("Content-Type"), ";")[0])
	if !strings.HasPrefix(strings.ToLower(ct), "image/") {
		ct = http.DetectContentType(data)
	}
	if !strings.HasPrefix(strings.ToLower(ct), "image/") {
		return nil, errors.New("respuesta remota no es una imagen")
	}
	if err := os.MkdirAll(c.dir, 0o755); err != nil {
		return nil, err
	}
	expiry := extractSignedExpiry(parsed)
	dataPath, metaPath := c.pathsFor(entity, id)
	if err := writeAtomic(dataPath, data); err != nil {
		return nil, err
	}
	metaBytes, _ := json.Marshal(coverMeta{ContentType: ct, ExpiryAt: expiry})
	_ = writeAtomic(metaPath, metaBytes)
	return &ports.CachedCover{
		LocalPath:   dataPath,
		ContentType: ct,
		Data:        data,
		ExpiryAt:    expiry,
	}, nil
}

func writeAtomic(target string, data []byte) error {
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	if err := os.Rename(tmp, target); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return nil
}

// extractSignedExpiry calcula expiración RFC3339 si la URL incluye parámetros prefirmados de S3/Notion.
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
