package sqlite

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"modernc.org/sqlite"
)

//go:embed migrations/0001_init.sql
var initMigrationSQL string

const safeDSNParams = "_busy_timeout=15000&_journal_mode=WAL&_synchronous=NORMAL&_foreign_keys=on&_txlock=immediate"

var strictPragmasOnce sync.Once

// BuildValidatedDSN valida y normaliza DATABASE_URL añadiendo los PRAGMAs seguros requeridos.
func BuildValidatedDSN(rawURL string) (string, string, error) {
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" {
		trimmed = "file:./data/entertainment.db"
	}
	if strings.ContainsRune(trimmed, ';') || strings.ContainsRune(trimmed, 0) {
		return "", "", errors.New("DATABASE_URL inválida: contiene caracteres no permitidos")
	}

	rawPath := trimmed
	if strings.HasPrefix(strings.ToLower(trimmed), "file:") {
		rawPath = trimmed[5:]
	}
	if qIdx := strings.IndexByte(rawPath, '?'); qIdx >= 0 {
		query := rawPath[qIdx+1:]
		rawPath = rawPath[:qIdx]
		if parsed, err := url.ParseQuery(query); err == nil {
			for k := range parsed {
				if strings.EqualFold(k, "_pragma") {
					return "", "", errors.New("DATABASE_URL inválida: parámetro _pragma prohibido")
				}
			}
		}
	}

	if rawPath == ":memory:" {
		return "file::memory:?cache=shared&" + safeDSNParams, ":memory:", nil
	}
	// Quitar triple-slash en rutas estilo file:///C:/... en Windows o file:///app/... en Linux.
	if strings.HasPrefix(rawPath, "//") {
		rawPath = strings.TrimPrefix(rawPath, "//")
	}
	if len(rawPath) >= 3 && rawPath[0] == '/' && rawPath[2] == ':' {
		rawPath = rawPath[1:]
	}
	if rawPath == "" {
		return "", "", errors.New("DATABASE_URL inválida: ruta de archivo vacía")
	}

	fsPath := filepath.FromSlash(rawPath)
	uriPath := filepath.ToSlash(fsPath)
	dsn := "file:" + uriPath + "?" + safeDSNParams
	return dsn, fsPath, nil
}

// Open abre la conexión SQLite con StrictPragmas(true), pool serializado (1) y WAL activo.
func Open(rawURL string) (*sql.DB, error) {
	strictPragmasOnce.Do(func() {
		sqlite.StrictPragmas(true)
	})

	dsn, fsPath, err := BuildValidatedDSN(rawURL)
	if err != nil {
		return nil, err
	}
	if fsPath != ":memory:" {
		dir := filepath.Dir(fsPath)
		if dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o755); err != nil {
				return nil, fmt.Errorf("create sqlite dir %q: %w", dir, err)
			}
		}
	}

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)
	db.SetConnMaxLifetime(0)
	return db, nil
}

type columnMigration struct {
	table string
	name  string
	def   string
}

var extraColumns = []columnMigration{
	{"games", "notionGenres", `TEXT NOT NULL DEFAULT '[]'`},
	{"games", "rating", `REAL`},
	{"games", "completedAt", `TEXT`},
	{"games", "completionDate", `TEXT`},
	{"games", "userNotes", `TEXT`},
	{"games", "personalSummary", `TEXT`},
	{"games", "summary", `TEXT`},
	{"games", "coverExpiryAt", `TEXT`},
	{"games", "coverLocalPath", `TEXT`},
	{"games", "pendingPush", `INTEGER NOT NULL DEFAULT 0`},
	{"movies", "completionDate", `TEXT`},
	{"movies", "rating", `REAL`},
	{"movies", "summary", `TEXT`},
	{"movies", "coverExpiryAt", `TEXT`},
	{"movies", "coverLocalPath", `TEXT`},
	{"movies", "pendingPush", `INTEGER NOT NULL DEFAULT 0`},
}

// Migrate ejecuta el esquema idempotente embebido y aplica columnas faltantes con PRAGMA table_info.
func Migrate(ctx context.Context, db *sql.DB) error {
	if _, err := db.ExecContext(ctx, initMigrationSQL); err != nil {
		return fmt.Errorf("exec init migration: %w", err)
	}
	for _, col := range extraColumns {
		exists, err := columnExists(ctx, db, col.table, col.name)
		if err != nil {
			return err
		}
		if exists {
			continue
		}
		stmt := fmt.Sprintf(`ALTER TABLE "%s" ADD COLUMN "%s" %s`, col.table, col.name, col.def)
		if _, err := db.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("alter %s.%s: %w", col.table, col.name, err)
		}
	}
	return nil
}

func columnExists(ctx context.Context, db *sql.DB, table, column string) (bool, error) {
	rows, err := db.QueryContext(ctx, fmt.Sprintf(`PRAGMA table_info("%s")`, table))
	if err != nil {
		return false, fmt.Errorf("pragma table_info %s: %w", table, err)
	}
	defer rows.Close()
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull int
		var dflt sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			return false, err
		}
		if strings.EqualFold(name, column) {
			return true, nil
		}
	}
	return false, rows.Err()
}

// SchemaReady verifica la existencia de la tabla principal games.
func SchemaReady(ctx context.Context, db *sql.DB) bool {
	if db == nil {
		return false
	}
	var name string
	err := db.QueryRowContext(ctx, `SELECT name FROM sqlite_master WHERE type='table' AND name='games';`).Scan(&name)
	return err == nil && name == "games"
}

// WaitOptions parametriza el backoff exponencial para discos lentos o volumen frío.
type WaitOptions struct {
	MaxRetries   int
	InitialDelay time.Duration
	MaxDelay     time.Duration
	Logger       *slog.Logger
}

// WaitForDatabase reintenta conexión y migración idempotente con backoff 2s..15s.
func WaitForDatabase(ctx context.Context, db *sql.DB, opts WaitOptions) error {
	if opts.InitialDelay <= 0 {
		opts.InitialDelay = 2 * time.Second
	}
	if opts.MaxDelay <= 0 {
		opts.MaxDelay = 15 * time.Second
	}
	if opts.Logger == nil {
		opts.Logger = slog.Default()
	}
	delay := opts.InitialDelay
	attempt := 0
	for {
		attempt++
		err := func() error {
			pctx, cancel := context.WithTimeout(ctx, 10*time.Second)
			defer cancel()
			if err := db.PingContext(pctx); err != nil {
				return fmt.Errorf("ping: %w", err)
			}
			if err := Migrate(pctx, db); err != nil {
				return fmt.Errorf("migrate: %w", err)
			}
			if !SchemaReady(pctx, db) {
				return errors.New("schema check failed: games table missing")
			}
			return nil
		}()
		if err == nil {
			opts.Logger.Info("sqlite_ready", "attempt", attempt)
			return nil
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if opts.MaxRetries > 0 && attempt >= opts.MaxRetries {
			return err
		}
		opts.Logger.Warn("sqlite_waiting", "attempt", attempt, "delayMs", delay.Milliseconds(), "error", err)
		select {
		case <-time.After(delay):
		case <-ctx.Done():
			return ctx.Err()
		}
		delay *= 2
		if delay > opts.MaxDelay {
			delay = opts.MaxDelay
		}
	}
}
