"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { Activity, Sparkles, BarChart3 } from "lucide-react";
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
        "flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-7 border-b border-zinc-200 dark:border-white/10 transition-colors duration-200",
        className
      )}
    >
      <div className="flex items-center gap-4 min-w-0 flex-1">
        {/* Official Brand Logo with Crimson Border */}
        <div className="relative group shrink-0">
          <div className="p-2 sm:p-2.5 rounded-2xl bg-white dark:bg-zinc-900 border-2 border-rose-500/40 dark:border-rose-500/60 shadow-lg shadow-rose-500/10 group-hover:border-rose-500 group-hover:shadow-rose-500/20 transition-all duration-300">
            <Image
              src={logoSrc}
              alt="Victor Engineer Brand Logo"
              width={160}
              height={38}
              priority
              unoptimized
              onError={() => setImgError(true)}
              className="h-7 sm:h-8 w-auto object-contain select-none"
            />
          </div>
          {/* Version Badge */}
          <span className="absolute -bottom-2 -right-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-rose-600 text-white shadow-sm border border-rose-400/40 whitespace-nowrap">
            {version}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1">
            <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-500 dark:text-zinc-400 font-bold whitespace-nowrap">
              Personal Engineering Suite
            </span>
            <span className="text-zinc-400 dark:text-zinc-600">•</span>
            <span className="text-[11px] font-mono text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1 whitespace-nowrap">
              <Sparkles className="w-3 h-3 shrink-0" /> Obsidian & Crimson
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-zinc-900 dark:text-white leading-tight">
            Rastreador de Entretenimiento
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
            Centro de comando para videojuegos, cinefilia y enriquecimiento IA.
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

          {/* Dark / Light Mode Toggle */}
          <ThemeToggle />

          {/* Analytics & Trends Button */}
          {onOpenAnalytics && (
            <button
              type="button"
              onClick={onOpenAnalytics}
              title="Analíticas & Métricas"
              aria-label="Abrir modal de Analíticas y Métricas"
              className="group h-9 flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 hover:border-rose-500/30 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-200 dark:border-white/10 dark:hover:border-rose-500/30 shadow-xs transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="w-3.5 h-3.5 text-rose-500 group-hover:scale-110 transition-transform duration-200 shrink-0" />
              <span className="hidden sm:inline">Analíticas</span>
            </button>
          )}

          {/* Telemetry & System Button */}
          {handleOpenTelemetry && (
            <button
              type="button"
              onClick={handleOpenTelemetry}
              title="Sistema & Telemetría"
              aria-label="Abrir modal de Sistema y Telemetría"
              className="group h-9 flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200 hover:border-rose-500/30 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-200 dark:border-white/10 dark:hover:border-rose-500/30 shadow-xs transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5 text-rose-500 group-hover:rotate-12 transition-transform duration-200 shrink-0" />
              <span className="hidden sm:inline">Telemetría & IA</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export default BrandHeader;
