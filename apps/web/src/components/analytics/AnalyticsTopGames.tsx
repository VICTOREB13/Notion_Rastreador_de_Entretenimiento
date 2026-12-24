"use client";

import React from "react";
import { Trophy, Gamepad2 } from "lucide-react";
import { cn, formatHours } from "@/lib/utils";
import type { AnalyticsData } from "@/lib/types";

export function AnalyticsTopGames({ topGames }: { topGames: AnalyticsData["topGames"] }) {
  const maxPlaytime = Math.max(...topGames.map((g) => g.hours), 1);

  return (
    <section className="p-4 sm:p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-white/10 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="eyebrow-caps flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
          <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          Top 5 juegos
        </h3>
        <span className="text-xs text-zinc-600 dark:text-zinc-400">Acumulado histórico</span>
      </div>

      {topGames.length === 0 ? (
        <p className="text-xs text-zinc-600 dark:text-zinc-400 py-4 text-center">
          No hay datos suficientes todavía.
        </p>
      ) : (
        <div className="space-y-3.5">
          {topGames.map((game, idx) => {
            const ratio = Math.max(0.03, Math.min(1, game.hours / maxPlaytime));
            const percentage = Math.round((game.hours / maxPlaytime) * 100);
            const rank = idx + 1;

            return (
              <div key={game.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "tabular-figures w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0",
                        rank === 1
                          ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                          : "bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      )}
                    >
                      {rank}
                    </span>

                    {game.coverUrl ? (
                      <img
                        src={game.coverUrl}
                        alt={game.title}
                        loading="lazy"
                        decoding="async"
                        className="w-8 h-8 rounded-md object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-md bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                        <Gamepad2 className="w-4 h-4 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                      </div>
                    )}

                    <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                      {game.title}
                    </span>
                  </div>

                  <div className="tabular-figures flex items-center gap-1.5 shrink-0">
                    <span className="font-bold text-zinc-900 dark:text-zinc-100">
                      {formatHours(game.hours)}
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-400">({percentage}%)</span>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden" aria-hidden="true">
                  <div
                    className={cn(
                      "progress-bar-fill h-full w-full rounded-full",
                      rank === 1
                        ? "bg-linear-to-r from-amber-500 to-rose-500"
                        : rank === 2
                        ? "bg-rose-500"
                        : "bg-zinc-500 dark:bg-zinc-600"
                    )}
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
