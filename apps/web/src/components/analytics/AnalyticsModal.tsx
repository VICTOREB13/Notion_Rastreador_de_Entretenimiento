"use client";

import React, { useState } from "react";
import { TrendingUp, AlertCircle } from "lucide-react";
import { DialogModal } from "@/components/ui/DialogModal";
import { useAnalyticsQuery } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { AnalyticsKpiGrid } from "./AnalyticsKpiGrid";
import { AnalyticsTopGames } from "./AnalyticsTopGames";
import { AnalyticsGenreBreakdown } from "./AnalyticsGenreBreakdown";

export interface AnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDays?: number;
}

export function AnalyticsModal({
  isOpen,
  onClose,
  initialDays = 30,
}: AnalyticsModalProps) {
  const [days, setDays] = useState<number>(initialDays);
  const { data: analytics, isLoading, isError, refetch } = useAnalyticsQuery(days);

  const topGames = analytics?.topGames || [];
  const genreDistribution = analytics?.genreDistribution || [];

  return (
    <DialogModal
      isOpen={isOpen}
      onClose={onClose}
      title="Analíticas"
      subtitle="Resumen de horas jugadas, películas vistas y géneros."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/10">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <TrendingUp className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            <span>Periodo</span>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-white/10 text-xs">
            {[
              { label: "7 días", value: 7 },
              { label: "30 días", value: 30 },
              { label: "90 días", value: 90 },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDays(option.value)}
                aria-pressed={days === option.value}
                className={cn(
                  "px-3 py-1.5 rounded-lg font-medium transition-[background-color,color] duration-150 cursor-pointer text-xs min-h-[36px] sm:min-h-[30px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50",
                  days === option.value
                    ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs font-semibold"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="space-y-4" role="status" aria-label="Cargando analíticas">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60" />
              ))}
            </div>
            <div className="h-44 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60" />
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              No se pudieron cargar las analíticas.
            </span>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500 cursor-pointer shrink-0"
            >
              Reintentar
            </button>
          </div>
        )}

        {!isLoading && !isError && (
          <>
            <AnalyticsKpiGrid summary={analytics?.summary} />
            <AnalyticsTopGames topGames={topGames} />
            <AnalyticsGenreBreakdown genreDistribution={genreDistribution} />
          </>
        )}
      </div>
    </DialogModal>
  );
}

export default AnalyticsModal;
