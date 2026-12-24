package domain

import (
	"testing"
	"time"
)

func TestNormalizer_CleanGameTitleAndIdempotence(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"", ""},
		{"Cyberpunk 2077®", "cyberpunk 2077"},
		{"Pokémon™ Escarlata: Edición!", "pokemon escarlata edicion"},
		{"The Witcher 3: Wild Hunt 🎮", "the witcher 3 wild hunt"},
		{"  Half-Life   2  ", "half life 2"},
		{"NieR: Automata — Become As Gods", "nier automata become as gods"},
	}
	for _, tc := range cases {
		got := CleanGameTitle(tc.in)
		if got != tc.want {
			t.Errorf("CleanGameTitle(%q) = %q, want %q", tc.in, got, tc.want)
		}
		if again := CleanGameTitle(got); again != got {
			t.Errorf("CleanGameTitle not idempotent: %q -> %q", got, again)
		}
	}
}

func TestNormalizer_SimilarityRatio(t *testing.T) {
	if r := ComputeSimilarityRatio("Cyberpunk 2077", "Cyberpunk 2077®"); r != 1.0 {
		t.Fatalf("expected 1.0, got %v", r)
	}
	if r := ComputeSimilarityRatio("a", "b"); r != 0.0 {
		t.Fatalf("expected 0.0 for short strings, got %v", r)
	}
	if r := ComputeSimilarityRatio("The Witcher 3", "The Witcher 3 Wild Hunt"); r <= 0.5 || r >= 1.0 {
		t.Fatalf("unexpected similarity ratio: %v", r)
	}
	if r := ComputeSimilarityRatio("Hollow Knight", "Oppenheimer"); r >= 0.4 {
		t.Fatalf("unrelated titles scored too high: %v", r)
	}
}

func TestNormalizer_NotionAndModelHelpers(t *testing.T) {
	uuid := "8a92f0b3-c4d5-e6f7-a8b9-c0d1e2f3a4b5"
	if got := CleanNotionID(" https://notion.so/ws/" + uuid + "?v=abc "); got != uuid {
		t.Errorf("CleanNotionID UUID = %q, want %q", got, uuid)
	}
	hex32 := "8a92f0b3c4d5e6f7a8b9c0d1e2f3a4b5"
	if got := CleanNotionID("\"https://notion.so/ws/Videojuegos-" + hex32 + "?v=12345678901234567890123456789012\""); got != hex32 {
		t.Errorf("CleanNotionID hex32 = %q, want %q", got, hex32)
	}
	if got := CleanNotionToken(" 'secret_abc' "); got != "secret_abc" {
		t.Errorf("CleanNotionToken = %q, want secret_abc", got)
	}
	if got := NormalizeAIModel(" \"gemini 2.5 flash\" "); got != "gemini-2.5-flash" {
		t.Errorf("NormalizeAIModel = %q, want gemini-2.5-flash", got)
	}
	title, year := ExtractTitleAndYear("Oppenheimer (2023)")
	if title != "Oppenheimer" || year == nil || *year != 2023 {
		t.Errorf("ExtractTitleAndYear = (%q, %v), want (Oppenheimer, 2023)", title, year)
	}
	d := time.Date(2026, 12, 24, 23, 30, 0, 0, time.Local)
	if got := FormatLocalDate(d); got != "2026-12-24" {
		t.Errorf("FormatLocalDate = %q, want 2026-12-24", got)
	}
}
