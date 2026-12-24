package domain

import (
	"crypto/rand"
	"encoding/hex"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"
)

var (
	reNonAlnum    = regexp.MustCompile(`[^a-zA-Z0-9\s]`)
	reMultiSpace  = regexp.MustCompile(`\s+`)
	reUUID        = regexp.MustCompile(`(?i)[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}`)
	reHex32       = regexp.MustCompile(`(?i)[a-f0-9]{32}`)
	reYearInTitle = regexp.MustCompile(`^(.+?)\s*\((\d{4})\)$`)
)

// CleanGameTitle normaliza títulos para deduplicación fuzzy de forma idempotente.
func CleanGameTitle(title string) string {
	if title == "" {
		return ""
	}
	t := transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)))
	decomposed, _, err := transform.String(t, title)
	if err != nil {
		decomposed = title
	}
	var b strings.Builder
	b.Grow(len(decomposed))
	for _, r := range decomposed {
		switch {
		case r == '™' || r == '®' || r == '©':
			continue
		case (r >= 0x1F300 && r <= 0x1F9FF) || (r >= 0x2600 && r <= 0x26FF) || (r >= 0x2700 && r <= 0x27BF):
			continue
		default:
			b.WriteRune(r)
		}
	}
	cleaned := reNonAlnum.ReplaceAllString(b.String(), " ")
	cleaned = strings.ToLower(cleaned)
	cleaned = reMultiSpace.ReplaceAllString(cleaned, " ")
	return strings.TrimSpace(cleaned)
}

// CleanMovieTitle normaliza el título de una película incluyendo el año para evitar colisiones de remakes.
func CleanMovieTitle(title string, year *int) string {
	base := CleanGameTitle(title)
	if base == "" {
		return ""
	}
	if year != nil && *year > 0 {
		suffix := strconv.Itoa(*year)
		if base != suffix && !strings.HasSuffix(base, " "+suffix) {
			return base + " " + suffix
		}
	}
	return base
}

// ComputeSimilarityRatio calcula el coeficiente de Sørensen-Dice en [0.0, 1.0].
func ComputeSimilarityRatio(strA, strB string) float64 {
	a := CleanGameTitle(strA)
	b := CleanGameTitle(strB)
	if a == b {
		return 1.0
	}
	if len(a) < 2 || len(b) < 2 {
		return 0.0
	}
	bigrams := func(s string) map[string]int {
		m := make(map[string]int, len(s)-1)
		for i := 0; i < len(s)-1; i++ {
			m[s[i:i+2]]++
		}
		return m
	}
	ba := bigrams(a)
	bb := bigrams(b)
	intersection := 0
	for bg, countA := range ba {
		if countB := bb[bg]; countB > 0 {
			if countA < countB {
				intersection += countA
			} else {
				intersection += countB
			}
		}
	}
	total := (len(a) - 1) + (len(b) - 1)
	ratio := (2.0 * float64(intersection)) / float64(total)
	return math.Round(ratio*10000) / 10000
}

// FormatLocalDate devuelve YYYY-MM-DD en la zona horaria local.
func FormatLocalDate(t time.Time) string {
	return t.Local().Format("2006-01-02")
}

// CleanNotionID extrae un UUID o hex32 desde URLs o cadenas de Notion.
func CleanNotionID(rawID string) string {
	if rawID == "" {
		return ""
	}
	cleaned := strings.TrimSpace(rawID)
	cleaned = stripQuotes(cleaned)
	if idx := strings.IndexAny(cleaned, "?#"); idx >= 0 {
		cleaned = cleaned[:idx]
	}
	if m := reUUID.FindString(cleaned); m != "" {
		return strings.ToLower(m)
	}
	if m := reHex32.FindString(cleaned); m != "" {
		return strings.ToLower(m)
	}
	if idx := strings.LastIndex(cleaned, "/"); idx >= 0 && idx+1 < len(cleaned) {
		return cleaned[idx+1:]
	}
	return cleaned
}

// CleanNotionToken remueve comillas envolventes y espacios residuales.
func CleanNotionToken(rawToken string) string {
	if rawToken == "" {
		return ""
	}
	return stripQuotes(strings.TrimSpace(rawToken))
}

// NormalizeAIModel limpia comillas/espacios y convierte espacios internos en guiones.
func NormalizeAIModel(rawModel string) string {
	cleaned := strings.TrimSpace(stripQuotes(strings.TrimSpace(rawModel)))
	if cleaned == "" {
		return ""
	}
	return reMultiSpace.ReplaceAllString(cleaned, "-")
}

// ExtractTitleAndYear separa "Título (YYYY)" en título limpio y año opcional.
func ExtractTitleAndYear(rawTitle string) (string, *int) {
	trimmed := strings.TrimSpace(rawTitle)
	m := reYearInTitle.FindStringSubmatch(trimmed)
	if len(m) == 3 {
		year := 0
		for _, ch := range m[2] {
			year = year*10 + int(ch-'0')
		}
		return strings.TrimSpace(m[1]), &year
	}
	return trimmed, nil
}

// NewID genera un identificador compacto y único compatible con SQLite PK texto.
func NewID() string {
	var b [12]byte
	if _, err := rand.Read(b[:]); err != nil {
		return time.Now().UTC().Format("20060102150405.000000000")
	}
	return "c" + hex.EncodeToString(b[:])
}

func stripQuotes(s string) string {
	if len(s) >= 2 && ((s[0] == '"' && s[len(s)-1] == '"') || (s[0] == '\'' && s[len(s)-1] == '\'')) {
		return s[1 : len(s)-1]
	}
	return s
}
