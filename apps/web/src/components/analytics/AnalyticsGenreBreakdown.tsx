"use client";

import React from "react";
import { Layers } from "lucide-react";
import type { AnalyticsData } from "@/lib/types";

export function AnalyticsGenreBreakdown({
  genreDistribution,
}: {
  genreDistribution: AnalyticsData["genreDistribution"];
}) {
  const maxGenreCount = Math.max(...genreDistribution.map((g) => g.count), 1);

  return (
    <section className="p-4 sm:p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="eyebrow-caps flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
          <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          Géneros destacados
        </h3>
        <span className="tabular-figures text-xs text-zinc-600 dark:text-zinc-400">
          {genreDistribution.length} categorías
        </span>
      </div>

      {genreDistribution.length === 0 ? (
        <p className="text-xs text-zinc-600 dark:text-zinc-400 py-3 text-center">
          Sin géneros catalogados.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {genreDistribution.slice(0, 8).map((item) => {
            const ratio = Math.max(0.05, Math.min(1, item.count / maxGenreCount));
            return (
              <div
                key={item.genre}
                className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                    {item.genre}
                  </span>
                  <span className="tabular-figures font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                    {item.count}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden" aria-hidden="true">
                  <div
                    className="progress-bar-fill h-full w-full rounded-full bg-sky-500"
                    style={{ transform: `scaleX(${ratio})` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
