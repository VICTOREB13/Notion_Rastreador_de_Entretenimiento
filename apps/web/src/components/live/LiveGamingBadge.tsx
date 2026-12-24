"use client";

import React from "react";
import { Clock } from "lucide-react";
import { cn, formatMinutes } from "@/lib/utils";
import type { LiveSteamStatus } from "@/lib/types";

export interface LiveGamingBadgeProps {
  status?: LiveSteamStatus;
  isLoading?: boolean;
  className?: string;
}

export function LiveGamingBadge({ status, isLoading, className }: LiveGamingBadgeProps) {
  if (isLoading) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-xs text-zinc-600 dark:text-zinc-400",
          className
        )}
      >
        <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-600" aria-hidden="true" />
        <span>Consultando Steam...</span>
      </div>
    );
  }

  const isLive = Boolean(status?.isPlaying && status?.game?.title);
  const activeGame = status?.game;

  if (isLive && activeGame) {
    return (
      <div
        className={cn(
          "surface-enter inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-500/35 dark:border-emerald-500/30 text-xs text-emerald-900 dark:text-emerald-200 shadow-xs select-none",
          className
        )}
      >
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
        <div className="flex items-center gap-1.5 font-medium min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            En vivo
          </span>
          <span className="font-semibold text-emerald-950 dark:text-emerald-100 max-w-[180px] sm:max-w-[260px] truncate">
            {activeGame.title}
          </span>
        </div>
        {activeGame.sessionMinutes ? (
          <span className="tabular-figures hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-900/40 px-1.5 py-0.5 rounded-md border border-emerald-500/25 dark:border-emerald-500/20 whitespace-nowrap">
            <Clock className="w-2.5 h-2.5" aria-hidden="true" />
            {formatMinutes(activeGame.sessionMinutes)}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900/80 border border-zinc-200 dark:border-white/10 text-xs text-zinc-600 dark:text-zinc-400 select-none",
        className
      )}
    >
      <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-500" aria-hidden="true" />
      <span className="font-medium">Steam en espera</span>
    </div>
  );
}

export default LiveGamingBadge;
