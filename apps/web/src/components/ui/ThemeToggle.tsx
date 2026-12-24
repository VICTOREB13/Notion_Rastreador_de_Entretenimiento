"use client";

import React, { useState, useEffect } from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme =
      theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
    setTheme(next, e);
  };

  const getLabel = () => {
    if (!mounted) return "Cambiar tema (Atajo: T)";
    if (theme === "dark") return "Tema: Oscuro (clic para Claro, Atajo: T)";
    if (theme === "light") return "Tema: Claro (clic para Sistema, Atajo: T)";
    return "Tema: Sistema (clic para Oscuro, Atajo: T)";
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      className={cn(
        "relative w-10 h-10 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-[transform,background-color,border-color,color] duration-150 ease-(--ease-out) cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 shadow-xs",
        "bg-white border border-zinc-200 text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100 hover:border-zinc-300",
        "dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-zinc-100 dark:hover:border-zinc-700",
        className
      )}
      aria-label={getLabel()}
      title={getLabel()}
    >
      {!mounted ? (
        <Sun className="h-4 w-4 opacity-0" aria-hidden="true" />
      ) : theme === "system" ? (
        <Monitor className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
      ) : theme === "light" ? (
        <Sun className="h-4 w-4 text-amber-600" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-rose-400" aria-hidden="true" />
      )}
      <span className="sr-only">{getLabel()}</span>
    </button>
  );
}

export default ThemeToggle;
