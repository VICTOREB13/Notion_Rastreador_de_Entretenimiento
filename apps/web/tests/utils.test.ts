import { describe, test, expect } from "bun:test";
import {
  cn,
  formatHours,
  formatMinutes,
  formatRating,
  getRatingAriaLabel,
  getPersonalReview,
  formatDate,
  safeExternalUrl,
} from "../src/lib/utils";

describe("apps/web utils", () => {
  test("cn merges classes and resolves Tailwind conflicts", () => {
    expect(cn("p-4 bg-red-500", "p-2", false && "hidden", "text-white")).toBe(
      "bg-red-500 p-2 text-white"
    );
  });

  test("formatHours enforces 1 decimal consistently including invalid values", () => {
    expect(formatHours(null)).toBe("0.0 hrs");
    expect(formatHours(undefined)).toBe("0.0 hrs");
    expect(formatHours(NaN)).toBe("0.0 hrs");
    expect(formatHours(Infinity)).toBe("0.0 hrs");
    expect(formatHours(0)).toBe("0.0 hrs");
    expect(formatHours(12)).toBe("12.0 hrs");
    expect(formatHours(290.24)).toBe("290.2 hrs");
  });

  test("formatMinutes handles zero, minutes, and hours", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(-10)).toBe("0m");
    expect(formatMinutes(null)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(90)).toBe("1h 30m");
    expect(formatMinutes(125)).toBe("2h 5m");
  });

  test("formatRating and getRatingAriaLabel cover 0, integers, decimals and invalid values", () => {
    expect(formatRating(null)).toBe("");
    expect(formatRating(undefined)).toBe("");
    expect(formatRating(NaN)).toBe("");
    expect(formatRating(-1)).toBe("");
    expect(formatRating(0)).toBe("0 / 5");
    expect(formatRating(4)).toBe("4 / 5");
    expect(formatRating(4.5)).toBe("4.5 / 5");

    expect(getRatingAriaLabel(null)).toBe("");
    expect(getRatingAriaLabel(-1)).toBe("");
    expect(getRatingAriaLabel(0)).toBe("Calificación personal 0 de 5");
    expect(getRatingAriaLabel(4.5)).toBe("Calificación personal 4.5 de 5");
  });

  test("getPersonalReview prioritizes summary, then userNotes, then personalSummary", () => {
    expect(getPersonalReview(null)).toBe("");
    expect(getPersonalReview({ summary: "  Reseña  ", userNotes: "Nota", personalSummary: "P" })).toBe("Reseña");
    expect(getPersonalReview({ summary: null, userNotes: "  Nota  ", personalSummary: "P" })).toBe("Nota");
    expect(getPersonalReview({ summary: null, userNotes: null, personalSummary: "  Personal  " })).toBe("Personal");
    expect(getPersonalReview({ summary: "   ", userNotes: "Fallback", personalSummary: null })).toBe("");
  });

  test("formatDate supports ISO YYYY-MM-DD and DD/MM/YYYY and rejects invalid calendar dates", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("not-a-date")).toBe("");
    expect(formatDate("2024-02-31")).toBe("");
    expect(formatDate("2023-02-29")).toBe("");
    expect(formatDate("31/02/2024")).toBe("");
    expect(formatDate("29/02/2023")).toBe("");

    expect(formatDate("2024-05-15")).toContain("2024");
    expect(formatDate("2024-05-15")).toContain("15");
    expect(formatDate("2024-05-15T12:30:00Z")).toContain("2024");
    expect(formatDate("2024-02-29")).toContain("2024");
    expect(formatDate("15/05/2024")).toContain("2024");
    expect(formatDate("15/05/2024")).toContain("15");
  });

  test("safeExternalUrl permits only http and https protocols", () => {
    expect(safeExternalUrl("https://store.steampowered.com/app/1091500")).toBe(
      "https://store.steampowered.com/app/1091500"
    );
    expect(safeExternalUrl("http://example.com/test")).toBe("http://example.com/test");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeExternalUrl("vbscript:msgbox(1)")).toBeNull();
    expect(safeExternalUrl("not-a-url")).toBeNull();
    expect(safeExternalUrl("")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});
