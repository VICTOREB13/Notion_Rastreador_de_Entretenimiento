"use client";

import React from "react";
import { cn } from "@/lib/utils";
import type { CategoryFilter } from "./catalogFilters";

export function BentoCatalogSkeleton({
  count = 8,
  category,
}: {
  count?: number;
  category: CategoryFilter;
}) {
  return (
    <div
      className="surface-enter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
      role="status"
      aria-label="Cargando catálogo"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`skeleton-${idx}`}
          className="relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] shadow-card flex flex-col justify-between"
        >
          <div>
            <div
              className={cn(
                "relative w-full bg-zinc-200/70 dark:bg-zinc-800/60 overflow-hidden",
                category === "MOVIES" ? "aspect-[2/3]" : "aspect-video"
              )}
            >
              <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.8s_infinite] motion-reduce:animate-none bg-linear-to-r from-transparent via-white/35 dark:via-white/10 to-transparent" />
            </div>

            <div className="p-4 space-y-2.5">
              <div className="h-3.5 w-20 bg-zinc-200 dark:bg-zinc-800 rounded" />
              <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-3/4" />
              <div className="h-3 bg-zinc-200/80 dark:bg-zinc-800/80 rounded w-full" />
            </div>
          </div>

          <div className="p-4 pt-0">
            <div className="pt-3 border-t border-zinc-200/60 dark:border-white/10 flex items-center justify-between">
              <div className="h-3.5 w-16 bg-zinc-200 dark:bg-zinc-800 rounded" />
              <div className="h-3.5 w-14 bg-zinc-200 dark:bg-zinc-800 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
