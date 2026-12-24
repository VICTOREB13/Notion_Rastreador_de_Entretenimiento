"use client";

import React from "react";
import { Clock, Gamepad2, Film, TrendingUp, CheckCircle2, Sparkles } from "lucide-react";
import { formatHours } from "@/lib/utils";
import type { AnalyticsSummary } from "@/lib/types";

export function AnalyticsKpiGrid({ summary }: { summary?: AnalyticsSummary }) {
  const moviePct =
    summary?.movieCompletionRate ??
    (summary?.totalMovies ? Math.round(((summary?.watchedMovies ?? 0) / summary.totalMovies) * 100) : 0);
  const watchHours = summary?.estimatedWatchTimeHours ?? (summary?.watchedMovies ?? 0) * 2;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="flex flex-col justify-between h-full min-h-[136px] p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <span className="eyebrow-caps text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Total horas
          </span>
          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Clock className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="my-auto py-2 text-2xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100 tracking-tight">
          {formatHours(summary?.totalPlaytimeHours)}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <TrendingUp className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          <span className="truncate">Tiempo en Steam</span>
        </div>
      </div>

      <div className="flex flex-col justify-between h-full min-h-[136px] p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <span className="eyebrow-caps text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Total juegos
          </span>
          <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Gamepad2 className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="my-auto py-2 text-2xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100 tracking-tight">
          {summary?.totalGames ?? 0}
        </div>
        <div className="tabular-figures flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {summary?.completedGames ?? 0} completados ({summary?.completionRate ?? 0}%)
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-between h-full min-h-[136px] p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <span className="eyebrow-caps text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Total películas
          </span>
          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <Film className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="my-auto py-2 text-2xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100 tracking-tight">
          {summary?.totalMovies ?? 0}
        </div>
        <div className="tabular-figures flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {summary?.watchedMovies ?? 0} vistas ({moviePct}%)
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-between h-full min-h-[136px] p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-white/10">
        <div className="flex items-center justify-between">
          <span className="eyebrow-caps text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Horas de cine
          </span>
          <div className="p-2 rounded-xl bg-[#01B4E4]/15 text-[#0284c7] dark:text-[#01B4E4]">
            <Clock className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="my-auto py-2 text-2xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100 tracking-tight">
          {formatHours(watchHours)}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <span className="truncate">Estimado visto</span>
        </div>
      </div>
    </div>
  );
}
