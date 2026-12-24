import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combina clases condicionales con resolución de conflictos Tailwind v4.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formatea horas con 1 decimal consistente en toda la aplicación (ej. "0.0 hrs", "14.8 hrs").
 */
export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return "0.0 hrs";
  const numeric = Number(hours);
  if (!Number.isFinite(numeric)) return "0.0 hrs";
  return `${numeric.toFixed(1)} hrs`;
}

/**
 * Formatea minutos a horas y minutos legibles.
 */
export function formatMinutes(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "0m";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

/**
 * Formatea la calificación personal sobre 5 (ej. "4.5 / 5", "4 / 5", "0 / 5").
 */
export function formatRating(rating: number | null | undefined): string {
  if (rating === null || rating === undefined) return "";
  const numeric = Number(rating);
  if (!Number.isFinite(numeric) || numeric < 0) return "";
  const formatted = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(1);
  return `${formatted} / 5`;
}

/**
 * Devuelve una etiqueta accesible para la calificación personal.
 */
export function getRatingAriaLabel(rating: number | null | undefined): string {
  const formatted = formatRating(rating);
  if (!formatted) return "";
  return `Calificación personal ${formatted.replace(" / ", " de ")}`;
}

/**
 * Devuelve la opinión personal priorizando summary, luego userNotes y personalSummary.
 */
export function getPersonalReview(item: {
  summary?: string | null;
  userNotes?: string | null;
  personalSummary?: string | null;
} | null | undefined): string {
  if (!item) return "";
  const candidate = item.summary ?? item.userNotes ?? item.personalSummary ?? "";
  return typeof candidate === "string" ? candidate.trim() : "";
}

/**
 * Valida una URL externa permitiendo únicamente esquemas http: y https:.
 */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function formatValidatedUtcDate(year: number, month: number, day: number): string {
  if (
    isNaN(year) ||
    isNaN(month) ||
    isNaN(day) ||
    year < 1900 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return "";
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return date.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Formatea una fecha ISO (YYYY-MM-DD / timestamp) o DD/MM/YYYY a español corto (ej. "15 may 2024").
 */
export function formatDate(dateString: string | null | undefined): string {
  if (!dateString || typeof dateString !== "string") return "";
  const trimmed = dateString.trim();
  if (!trimmed) return "";

  try {
    const raw = trimmed.split("T")[0];

    const isoParts = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoParts) {
      return formatValidatedUtcDate(
        Number(isoParts[1]),
        Number(isoParts[2]),
        Number(isoParts[3])
      );
    }

    const dmyParts = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmyParts) {
      return formatValidatedUtcDate(
        Number(dmyParts[3]),
        Number(dmyParts[2]),
        Number(dmyParts[1])
      );
    }

    if (raw.includes("-")) {
      return "";
    }

    const fallbackDate = new Date(trimmed);
    if (!isNaN(fallbackDate.getTime())) {
      const y = fallbackDate.getUTCFullYear();
      if (y >= 1900 && y <= 2200) {
        return fallbackDate.toLocaleDateString("es-ES", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        });
      }
    }

    return "";
  } catch {
    return "";
  }
}
