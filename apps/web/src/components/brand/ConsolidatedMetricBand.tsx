"use client";

import React from "react";
import { TrendingUp, Gamepad2, Clock, Flame, CheckCircle2, Film } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { cn } from "@/lib/utils";

export interface ConsolidatedMetricColumn {
  id?: string;
  icon?: React.ReactNode;
  label: string;
  value: string | number;
  caption?: string;
  trend?: { value: string; isPositive: boolean };
}

export interface ConsolidatedMetricBandProps {
  columns?: ConsolidatedMetricColumn[];
  className?: string;
}

export function ConsolidatedMetricBand({ columns, className }: ConsolidatedMetricBandProps) {
  const defaultColumns: ConsolidatedMetricColumn[] = [
    {
      id: "games",
      icon: <Gamepad2 className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
      label: "Videojuegos",
      value: 0,
      caption: "Títulos registrados",
    },
    {
      id: "hours",
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
      label: "Horas en Steam",
      value: "0.0 hrs",
      caption: "Tiempo acumulado",
    },
    {
      id: "streak",
      icon: <Flame className="w-4 h-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />,
      label: "Racha activa",
      value: "0 días",
      caption: "Días consecutivos",
    },
    {
      id: "movies",
      icon: <Film className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
      label: "Películas",
      value: 0,
      caption: "Títulos registrados",
    },
  ];

  const items = columns && columns.length > 0 ? columns : defaultColumns;

  const defaultIconMap: Record<string, React.ReactNode> = {
    games: <Gamepad2 className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />,
    hours: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
    streak: <Flame className="w-4 h-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />,
    completion: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
    movies: <Film className="w-4 h-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />,
  };

  const renderValue = (val: string | number) => {
    const str = String(val).trim();
    let suffix = "";
    let decimals = 0;
    if (str.endsWith("hrs")) {
      suffix = " hrs";
      decimals = 1;
    } else if (str.endsWith("%")) {
      suffix = "%";
      decimals = str.includes(".") ? 1 : 0;
    } else if (str.endsWith("días")) {
      suffix = " días";
      decimals = 0;
    } else if (str.endsWith("día")) {
      suffix = " día";
      decimals = 0;
    }
    return <CountUp to={val} suffix={suffix} decimals={decimals} duration={0.9} />;
  };

  return (
    <div
      className={cn(
        "bg-white dark:bg-[#111113] rounded-2xl border border-zinc-200 dark:border-white/10 shadow-card overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-white/10 text-zinc-900 dark:text-zinc-100",
        className
      )}
    >
      {items.map((col, index) => {
        const icon = col.icon || (col.id ? defaultIconMap[col.id] : null);
        return (
          <div
            key={col.id || index}
            className="p-4 sm:p-5 flex flex-col justify-between transition-colors duration-150 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                {icon && <span className="shrink-0">{icon}</span>}
                <span className="eyebrow-caps text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 truncate">
                  {col.label}
                </span>
              </div>

              {col.trend && (
                <span
                  className={cn(
                    "tabular-figures inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 border",
                    col.trend.isPositive
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                      : "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25"
                  )}
                >
                  <TrendingUp className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{col.trend.value}</span>
                </span>
              )}
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100 tracking-tight">
                {renderValue(col.value)}
              </div>
              {col.caption && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 truncate">
                  {col.caption}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default ConsolidatedMetricBand;
