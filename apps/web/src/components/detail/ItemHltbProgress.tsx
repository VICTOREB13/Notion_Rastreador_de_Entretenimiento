"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function ItemHltbProgress({
  hltbMain,
  hltbCompletionist,
  playtime,
}: {
  hltbMain?: number | null;
  hltbCompletionist?: number | null;
  playtime: number;
}) {
  const hltbTarget = hltbMain || hltbCompletionist || null;
  if (!hltbTarget) return null;
  const hltbPct = Math.min(100, (playtime / hltbTarget) * 100);

  return (
    <div className="mt-5 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/10 space-y-2.5">
      <div className="grid grid-cols-2 gap-3 text-center tabular-figures">
        <div>
          <span className="eyebrow-caps text-xs uppercase text-zinc-600 dark:text-zinc-400 block">
            Historia principal
          </span>
          <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            {hltbMain ? `${hltbMain} h` : "—"}
          </span>
        </div>
        <div>
          <span className="eyebrow-caps text-xs uppercase text-zinc-600 dark:text-zinc-400 block">
            Completista
          </span>
          <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            {hltbCompletionist ? `${hltbCompletionist} h` : "—"}
          </span>
        </div>
      </div>
      <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden" aria-hidden="true">
        <div
          className={cn(
            "progress-bar-fill h-full w-full rounded-full",
            hltbPct >= 100 ? "bg-emerald-500" : "bg-rose-500"
          )}
          style={{ transform: `scaleX(${hltbPct / 100})` }}
        />
      </div>
    </div>
  );
}
