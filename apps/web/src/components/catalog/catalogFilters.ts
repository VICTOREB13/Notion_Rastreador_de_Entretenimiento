import type { SelectOption } from "@/components/ui/CustomSelect";

export type CategoryFilter = "ALL" | "GAMES" | "MOVIES";
export type StatusFilter = "ALL" | "PLAYING" | "TODO" | "COMPLETED";
export type SortOption = "recent" | "playtime" | "rating" | "alphabetical";
export type DateRangeFilter =
  | "ALL"
  | "2026"
  | "2025"
  | "2024"
  | "2020-2023"
  | "2010-2019"
  | "CLASSIC";

export type GenreEntry = string | { name: string; count?: number };

export const DATE_RANGE_OPTIONS: SelectOption<DateRangeFilter>[] = [
  { value: "ALL", label: "Cualquier año" },
  { value: "2026", label: "2026", description: "Lanzamientos o actividad 2026" },
  { value: "2025", label: "2025", description: "Lanzamientos o actividad 2025" },
  { value: "2024", label: "2024", description: "Lanzamientos o actividad 2024" },
  { value: "2020-2023", label: "2020 - 2023", description: "Años 2020 a 2023" },
  { value: "2010-2019", label: "2010 - 2019", description: "Década 2010-2019" },
  { value: "CLASSIC", label: "Clásicos (<2010)", description: "Títulos previos a 2010" },
];

export function getItemYears(item: {
  year?: number | string | null;
  releaseYear?: number | string | null;
  completionDate?: string | null;
  completedAt?: string | null;
  lastPlayedAt?: string | null;
  startDate?: string | null;
  createdAt?: string | Date | null;
}): number[] {
  const years = new Set<number>();

  const extractYear = (val: number | string | Date | null | undefined): number | null => {
    if (val === null || val === undefined) return null;
    if (typeof val === "number" && !isNaN(val)) {
      if (val > 1800 && val < 2100) return Math.floor(val);
      return null;
    }
    if (val instanceof Date && !isNaN(val.getTime())) {
      const y = val.getFullYear();
      if (y > 1800 && y < 2100) return y;
      return null;
    }
    if (typeof val === "string") {
      const trimmed = val.trim();
      const match = trimmed.match(/^(\d{4})/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > 1800 && num < 2100) return num;
      }
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        if (y > 1800 && y < 2100) return y;
      }
    }
    return null;
  };

  const relYear = extractYear(item.year) ?? extractYear(item.releaseYear);
  if (relYear) years.add(relYear);

  const compYear = extractYear(item.completionDate) || extractYear(item.completedAt);
  if (compYear) years.add(compYear);

  const startYear = extractYear(item.startDate);
  if (startYear) years.add(startYear);

  const playedYear = extractYear(item.lastPlayedAt);
  if (playedYear) years.add(playedYear);

  if (years.size === 0) {
    const createdYear = extractYear(item.createdAt);
    if (createdYear) years.add(createdYear);
  }

  return Array.from(years);
}

export function isYearInDateRange(year: number, range: DateRangeFilter): boolean {
  if (typeof year !== "number" || isNaN(year) || year < 1800) return false;
  switch (range) {
    case "ALL":
      return true;
    case "2026":
      return year === 2026;
    case "2025":
      return year === 2025;
    case "2024":
      return year === 2024;
    case "2020-2023":
      return year >= 2020 && year <= 2023;
    case "2010-2019":
      return year >= 2010 && year <= 2019;
    case "CLASSIC":
      return year < 2010;
    default:
      return true;
  }
}

export function matchesDateRange(
  item: {
    year?: number | string | null;
    releaseYear?: number | string | null;
    completionDate?: string | null;
    completedAt?: string | null;
    lastPlayedAt?: string | null;
    startDate?: string | null;
    createdAt?: string | Date | null;
  },
  range?: DateRangeFilter | null
): boolean {
  if (!range || range === "ALL") return true;
  const years = getItemYears(item);
  if (years.length === 0) return false;
  return years.some((y) => isYearInDateRange(y, range));
}
