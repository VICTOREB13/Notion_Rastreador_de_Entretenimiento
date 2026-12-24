"use client";

import React from "react";
import { Gamepad2, Clock, Flame, Film } from "lucide-react";
import { ConsolidatedMetricBand } from "@/components/brand/ConsolidatedMetricBand";
import { formatHours } from "@/lib/utils";
import type { AnalyticsSummary } from "@/lib/types";

export function ShowcaseMetricsBand({
  summary,
  gamesCount,
  moviesCount,
}: {
  summary?: AnalyticsSummary;
  gamesCount: number;
  moviesCount: number;
}) {
  const streak = summary?.currentStreakDays ?? 0;

  return (
    <section id="metricas" className="mt-8">
      <h2 className="sr-only">Resumen de biblioteca</h2>
      <ConsolidatedMetricBand
        columns={[
          {
            id: "games",
            icon: <Gamepad2 className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
            label: "Juegos",
            value: summary?.totalGames ?? gamesCount,
            caption: `${summary?.completedGames ?? 0} completados`,
          },
          {
            id: "hours",
            icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
            label: "Horas en Steam",
            value: formatHours(summary?.totalPlaytimeHours),
            caption: "Tiempo acumulado",
          },
          {
            id: "streak",
            icon: <Flame className="w-4 h-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />,
            label: "Racha activa",
            value: streak === 1 ? "1 día" : `${streak} días`,
            caption: "Días consecutivos",
          },
          {
            id: "movies",
            icon: <Film className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
            label: "Películas",
            value: summary?.totalMovies ?? moviesCount,
            caption: `${summary?.watchedMovies ?? 0} vistas`,
          },
        ]}
      />
    </section>
  );
}
