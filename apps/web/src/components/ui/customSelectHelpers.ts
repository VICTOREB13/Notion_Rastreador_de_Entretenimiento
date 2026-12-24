import type React from "react";

export interface SelectOption<T = string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  badge?: string;
}

export interface CustomSelectProps<T = string> {
  value?: T;
  onChange?: (value: T) => void;
  options?: (SelectOption<T> | string | number)[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
  icon?: React.ComponentType<{ className?: string }>;
  align?: "left" | "right" | "auto";
  label?: string;
  ariaLabel?: string;
  error?: string | boolean;
  menuClassName?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  active?: boolean;
}

export function normalizeSelectOptions<T = string>(
  options: (SelectOption<T> | string | number)[]
): SelectOption<T>[] {
  if (!Array.isArray(options)) return [];
  return options
    .filter((opt) => opt !== null && opt !== undefined)
    .map((opt) =>
      typeof opt === "object"
        ? {
            value: opt.value,
            label: opt.label ?? String(opt.value),
            icon: opt.icon,
            badge: opt.badge,
            disabled: Boolean(opt.disabled),
            description: opt.description,
          }
        : { value: opt as unknown as T, label: String(opt), disabled: false }
    );
}

export const SELECT_SIZE_CLASSES = {
  sm: "h-9 px-3 text-xs rounded-xl gap-1.5",
  md: "h-10 px-3 text-xs font-semibold rounded-xl gap-2",
  lg: "h-11 px-4 text-sm font-semibold rounded-xl gap-2.5",
} as const;

export const SELECT_ICON_SIZES = {
  sm: "w-3.5 h-3.5",
  md: "w-3.5 h-3.5",
  lg: "w-4 h-4",
} as const;

export function getNextEnabledOptionIndex<T>(
  options: SelectOption<T>[],
  currentIndex: number,
  delta: 1 | -1
): number {
  if (!options.length) return -1;
  const base = currentIndex < 0 ? (delta === 1 ? -1 : 0) : currentIndex;
  for (let step = 1; step <= options.length; step++) {
    const idx = (base + delta * step + options.length) % options.length;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

export function filterSelectOptions<T>(
  options: SelectOption<T>[],
  query: string
): SelectOption<T>[] {
  const q = query.toLowerCase().trim();
  if (!q) return options;
  return options.filter(
    (opt) =>
      opt.label.toLowerCase().includes(q) ||
      String(opt.value).toLowerCase().includes(q) ||
      (opt.description && opt.description.toLowerCase().includes(q))
  );
}

export function computeFallbackPopoverStyle(
  rect: { top: number; bottom: number; left: number; right: number; width: number },
  align: "left" | "right" | "auto",
  viewportWidth: number,
  viewportHeight: number
): React.CSSProperties {
  const estimatedMenuHeight = 248;
  const spaceBelow = viewportHeight - rect.bottom - 8;
  const flipBlock = spaceBelow < estimatedMenuHeight && rect.top > spaceBelow;
  const maxWidth = Math.max(rect.width, 240);
  const clampedLeft = Math.max(8, Math.min(rect.left, viewportWidth - maxWidth - 8));
  return {
    top: flipBlock ? undefined : `${rect.bottom + 6}px`,
    bottom: flipBlock ? `${viewportHeight - rect.top + 6}px` : undefined,
    left: align === "right" ? undefined : `${clampedLeft}px`,
    right: align === "right" ? `${Math.max(8, viewportWidth - rect.right)}px` : undefined,
    minWidth: `${rect.width}px`,
    transformOrigin: flipBlock
      ? align === "right" ? "bottom right" : "bottom left"
      : align === "right" ? "top right" : "top left",
  };
}
