"use client";

import React, { useState, useRef, useEffect, useId, useMemo, useCallback } from "react";
import { ChevronDown, Check, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  normalizeSelectOptions,
  getNextEnabledOptionIndex,
  filterSelectOptions,
  computeFallbackPopoverStyle,
  SELECT_SIZE_CLASSES,
  SELECT_ICON_SIZES,
  type SelectOption,
  type CustomSelectProps,
} from "./customSelectHelpers";

export { normalizeSelectOptions, getNextEnabledOptionIndex, filterSelectOptions, computeFallbackPopoverStyle };
export type { SelectOption, CustomSelectProps };

export function CustomSelect<T = string>({
  value,
  onChange,
  options = [],
  placeholder = "Seleccionar...",
  disabled = false,
  className,
  size = "md",
  icon: LeadingIcon,
  align = "auto",
  label,
  ariaLabel,
  error,
  menuClassName,
  searchable = false,
  searchPlaceholder,
  active,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [fallbackPos, setFallbackPos] = useState<React.CSSProperties>({});

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);

  const rawId = useId();
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const listboxId = `select-listbox-${cleanId}`;
  const anchorName = `--select-anchor-${cleanId}`;

  const normalizedOptions = useMemo(() => normalizeSelectOptions(options), [options]);
  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => opt.value === value),
    [normalizedOptions, value]
  );

  const filteredOptions = useMemo(
    () => (searchable ? filterSelectOptions(normalizedOptions, searchQuery) : normalizedOptions),
    [normalizedOptions, searchable, searchQuery]
  );

  const isEffectivelyActive =
    active !== undefined
      ? active
      : value !== undefined && value !== null && value !== "" && value !== "ALL" && value !== "all";

  const updateFallbackPosition = useCallback(() => {
    const supportsAnchor =
      typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("position-area", "block-end");
    if (supportsAnchor || !triggerRef.current) return setFallbackPos({});
    const rect = triggerRef.current.getBoundingClientRect();
    setFallbackPos(computeFallbackPopoverStyle(rect, align, window.innerWidth, window.innerHeight));
  }, [align]);

  const closePopover = useCallback((returnFocus = false) => {
    const pop = popoverRef.current;
    if (pop && typeof pop.hidePopover === "function" && pop.matches(":popover-open")) {
      pop.hidePopover();
    } else {
      setIsOpen(false);
      setSearchQuery("");
      setActiveIndex(-1);
    }
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openPopover = useCallback((initialIndex?: number) => {
    if (disabled) return;
    updateFallbackPosition();
    const pop = popoverRef.current;
    const selIdx = filteredOptions.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(initialIndex ?? (selIdx >= 0 ? selIdx : getNextEnabledOptionIndex(filteredOptions, -1, 1)));
    if (pop && typeof pop.showPopover === "function") {
      if (!pop.matches(":popover-open")) pop.showPopover();
    } else {
      setIsOpen(true);
    }
  }, [disabled, filteredOptions, updateFallbackPosition, value]);

  useEffect(() => {
    const pop = popoverRef.current;
    if (!pop) return;
    const onToggle = (e: Event) => {
      const open = (e as ToggleEvent).newState === "open";
      setIsOpen(open);
      if (open) {
        updateFallbackPosition();
        if (searchable) requestAnimationFrame(() => searchInputRef.current?.focus());
      } else {
        setSearchQuery("");
        setActiveIndex(-1);
      }
    };
    pop.addEventListener("toggle", onToggle);
    return () => pop.removeEventListener("toggle", onToggle);
  }, [searchable, updateFallbackPosition]);

  useEffect(() => {
    if (isOpen && activeIndex >= 0) optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, activeIndex]);

  const handleSelectOption = (opt: SelectOption<T>) => {
    if (opt.disabled) return;
    onChange?.(opt.value);
    closePopover(true);
  };

  const handleNavigationKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) return openPopover();
      setActiveIndex((prev) => getNextEnabledOptionIndex(filteredOptions, prev, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) return openPopover(getNextEnabledOptionIndex(filteredOptions, 0, -1));
      setActiveIndex((prev) => getNextEnabledOptionIndex(filteredOptions, prev, -1));
    } else if (e.key === "Home" && isOpen && !searchable) {
      e.preventDefault();
      setActiveIndex(getNextEnabledOptionIndex(filteredOptions, -1, 1));
    } else if (e.key === "End" && isOpen && !searchable) {
      e.preventDefault();
      setActiveIndex(getNextEnabledOptionIndex(filteredOptions, 0, -1));
    } else if (e.key === "Enter" && isOpen && activeIndex >= 0 && filteredOptions[activeIndex]) {
      e.preventDefault();
      handleSelectOption(filteredOptions[activeIndex]);
    } else if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      closePopover(true);
    }
  };

  const sizeClasses = SELECT_SIZE_CLASSES[size];
  const iconSizes = SELECT_ICON_SIZES[size];
  const activeOptionId = isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div className={cn("relative inline-block text-left select-none font-sans w-full", className)}>
      {label && <label className="eyebrow-caps block text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">{label}</label>}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => (isOpen ? closePopover() : openPopover())}
        onKeyDown={handleNavigationKey}
        role="combobox"
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-expanded={isOpen}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel || (typeof label === "string" ? label : placeholder)}
        style={{ anchorName } as React.CSSProperties}
        className={cn(
          "w-full bg-white dark:bg-zinc-950 border text-zinc-900 dark:text-zinc-100 flex items-center justify-between transition-[border-color,background-color,color,transform] duration-150 ease-(--ease-out) cursor-pointer shadow-xs active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950",
          sizeClasses,
          error ? "border-red-500 ring-1 ring-red-500/20"
            : isOpen ? "border-rose-500 ring-2 ring-rose-500/20"
            : isEffectivelyActive ? "border-rose-500/50 bg-rose-500/5 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold"
            : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700",
          disabled && "opacity-50 cursor-not-allowed bg-zinc-100 dark:bg-zinc-900"
        )}
      >
        <div className="flex items-center gap-2 truncate min-w-0">
          {LeadingIcon && <LeadingIcon className={cn(iconSizes, isEffectivelyActive ? "text-rose-600 dark:text-rose-400" : "text-zinc-500 dark:text-zinc-400", "shrink-0")} />}
          {selectedOption?.icon && <span className="shrink-0">{selectedOption.icon}</span>}
          <span className={cn("truncate", !selectedOption && "text-zinc-600 dark:text-zinc-400 font-normal", isEffectivelyActive && "font-semibold text-rose-700 dark:text-rose-300")}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span className={cn("tabular-figures px-1.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0", isEffectivelyActive ? "bg-rose-500/15 text-rose-700 dark:text-rose-300" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300")}>
              {selectedOption.badge}
            </span>
          )}
        </div>
        <ChevronDown className={cn(iconSizes, "text-zinc-500 dark:text-zinc-400 transition-transform duration-150 ease-(--ease-out) shrink-0 ml-1.5", isOpen && "rotate-180 text-rose-600 dark:text-rose-400")} />
      </button>

      <div
        ref={popoverRef}
        id={listboxId}
        role="listbox"
        data-align={align === "right" ? "right" : "left"}
        popover="auto"
        style={{ positionAnchor: anchorName, ...fallbackPos } as React.CSSProperties}
        className={cn("anchored-popover-select bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-xl shadow-floating p-1.5 max-h-60 overflow-y-auto custom-scrollbar", menuClassName)}
      >
        {isOpen && (
          <>
            {searchable && (
              <div className="p-1 pb-1.5 border-b border-zinc-200/80 dark:border-zinc-800/80 sticky top-0 bg-white dark:bg-zinc-900 z-10 mb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    role="combobox"
                    aria-expanded={isOpen}
                    aria-autocomplete="list"
                    value={searchQuery}
                    onChange={(e) => {
                      const nextQuery = e.target.value;
                      setSearchQuery(nextQuery);
                      const nextFiltered = filterSelectOptions(normalizedOptions, nextQuery);
                      setActiveIndex(getNextEnabledOptionIndex(nextFiltered, -1, 1));
                    }}
                    placeholder={searchPlaceholder || "Filtrar opciones..."}
                    aria-label={searchPlaceholder || "Filtrar opciones"}
                    aria-controls={listboxId}
                    aria-activedescendant={activeOptionId}
                    className="w-full pl-7 pr-2 py-1.5 text-xs bg-zinc-100 dark:bg-zinc-800 rounded-lg border border-transparent focus:border-rose-500/60 focus:outline-hidden text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 [&::-webkit-search-cancel-button]:appearance-none"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => (["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key) ? handleNavigationKey(e) : e.stopPropagation())}
                  />
                </div>
              </div>
            )}
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400 text-center">No hay opciones disponibles</div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                return (
                  <div
                    key={`${String(opt.value)}-${idx}`}
                    ref={(el) => { optionRefs.current[idx] = el; }}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={opt.disabled}
                    onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                    onClick={() => handleSelectOption(opt)}
                    className={cn(
                      "w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors duration-100 cursor-pointer",
                      opt.disabled ? "opacity-40 cursor-not-allowed"
                        : isSelected ? "bg-rose-500/10 dark:bg-rose-600/20 text-rose-700 dark:text-rose-300 font-semibold"
                        : idx === activeIndex ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                        : "text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60"
                    )}
                  >
                    <div className="flex items-center gap-2 truncate min-w-0">
                      {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                      <div className="truncate">
                        <span className="block truncate">{opt.label}</span>
                        {opt.description && <span className="block text-[11px] text-zinc-600 dark:text-zinc-400 truncate">{opt.description}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {opt.badge && <span className="tabular-figures px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">{opt.badge}</span>}
                      {isSelected && <Check className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
      {error && typeof error === "string" && <p role="alert" className="mt-1 text-[11px] text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

export default CustomSelect;
