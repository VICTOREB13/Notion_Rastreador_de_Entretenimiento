"use client";

import React from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: Array<{ id: Theme; label: string; desc: string; icon: React.ReactNode }> = [
  { id: "dark", label: "Oscuro", desc: "Obsidian", icon: <Moon className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: "light", label: "Claro", desc: "Zinc claro", icon: <Sun className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: "system", label: "Sistema", desc: "Automático", icon: <Monitor className="w-3.5 h-3.5" aria-hidden="true" /> },
];

export function ThemeSelectorSection() {
  const { theme, setTheme } = useTheme();

  return (
    <section className="pt-3 border-t border-zinc-200 dark:border-white/10">
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="eyebrow-caps text-xs uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-bold flex items-center gap-1.5">
          <Sun className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
          Apariencia
        </h3>
        <span className="text-xs text-zinc-600 dark:text-zinc-400 capitalize">{theme}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {THEME_OPTIONS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTheme(t.id)}
            aria-pressed={theme === t.id}
            className={cn(
              "min-h-[52px] p-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-center transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out) active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50",
              theme === t.id
                ? "bg-rose-50 dark:bg-rose-950/30 border-rose-500 text-rose-700 dark:text-rose-300 font-semibold"
                : "bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700"
            )}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              {t.icon}
              <span>{t.label}</span>
            </div>
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400">{t.desc}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
