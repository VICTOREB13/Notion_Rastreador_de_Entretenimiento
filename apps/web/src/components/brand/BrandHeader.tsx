"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { Activity, BarChart3 } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { APP_VERSION } from "@/lib/version";

export interface BrandHeaderProps {
  version?: string;
  onOpenTelemetry?: () => void;
  onOpenSettings?: () => void;
  onOpenAnalytics?: () => void;
  statusContent?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function BrandHeader({
  version = APP_VERSION,
  onOpenTelemetry,
  onOpenSettings,
  onOpenAnalytics,
  statusContent,
  actions,
  className,
}: BrandHeaderProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setImgError(false);
  }, [resolvedTheme]);

  const handleOpenTelemetry = onOpenTelemetry || onOpenSettings;

  const logoSrc = imgError
    ? "/brand/ve-isotipo-red.svg"
    : mounted && resolvedTheme === "light"
    ? "/brand/ve-logo-horizontal-light-mode.svg"
    : "/brand/ve-logo-horizontal-dark-mode.svg";

  return (
    <header
      className={cn(
        "flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-7 border-b border-zinc-200 dark:border-white/10",
        className
      )}
    >
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <div className="relative shrink-0">
          <div className="p-2 sm:p-2.5 rounded-2xl bg-white dark:bg-zinc-900 border border-rose-500/45 dark:border-rose-500/55 shadow-card">
            <Image
              src={logoSrc}
              alt="Victor Engineer"
              width={160}
              height={38}
              priority
              unoptimized
              onError={() => setImgError(true)}
              className="h-7 sm:h-8 w-auto object-contain select-none"
            />
          </div>
          <span className="absolute -bottom-2 -right-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-rose-600 text-white shadow-xs border border-rose-400/40 whitespace-nowrap leading-none">
            {version}
          </span>
        </div>

        <div className="min-w-0">
          <p className="eyebrow-caps text-xs uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-semibold whitespace-nowrap mb-0.5">
            Biblioteca personal
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-zinc-900 dark:text-white leading-tight">
            Rastreador de Entretenimiento
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-1">
            Juegos, películas y reseñas en un solo lugar.
          </p>
        </div>
      </div>

      <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
        {statusContent && (
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {statusContent}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {actions}

          <ThemeToggle />

          {onOpenAnalytics && (
            <button
              type="button"
              onClick={onOpenAnalytics}
              aria-label="Abrir analíticas"
              className="h-10 sm:h-9 flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 hover:border-rose-500/35 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-200 dark:border-white/10 dark:hover:border-rose-500/35 shadow-xs transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out) active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
            >
              <BarChart3 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Analíticas</span>
            </button>
          )}

          {handleOpenTelemetry && (
            <button
              type="button"
              onClick={handleOpenTelemetry}
              aria-label="Abrir estado del sistema e IA"
              className="h-10 sm:h-9 flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 hover:border-rose-500/35 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-200 dark:border-white/10 dark:hover:border-rose-500/35 shadow-xs transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out) active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
            >
              <Activity className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Sistema</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export default BrandHeader;
