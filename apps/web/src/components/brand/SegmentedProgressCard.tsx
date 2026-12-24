"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SegmentedProgressCardProps {
  title?: string;
  subtitle?: string;
  currentPercentage?: number;
  targetPercentage?: number;
  count?: number;
  total?: number;
  className?: string;
}

export function SegmentedProgressCard({
  title = "Finalización de juegos",
  subtitle = "Backlog",
  currentPercentage = 0,
  targetPercentage = 50,
  count = 0,
  total = 0,
  className,
}: SegmentedProgressCardProps) {
  const clamped = Math.max(0, Math.min(100, currentPercentage));
  const isOptimal = clamped >= targetPercentage;

  return (
    <div
      className={cn(
        "h-full flex flex-col justify-between bg-white dark:bg-[#111113] border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-zinc-100 rounded-2xl border p-5 sm:p-6 shadow-card",
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="min-w-0">
          <span className="eyebrow-caps text-xs font-semibold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider block">
            {subtitle}
          </span>
          <h3 className="text-base font-bold font-display text-zinc-900 dark:text-zinc-100 mt-0.5 leading-snug truncate">
            {title}
          </h3>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border self-start",
            isOptimal
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
              : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
          )}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isOptimal ? "Meta cumplida" : "En progreso"}</span>
        </span>
      </div>

      <div className="mt-6 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100">
            {clamped.toFixed(1)}%
          </span>
          <span className="text-xs text-zinc-600 dark:text-zinc-400 font-medium">completados</span>
        </div>
        <div className="text-right shrink-0">
          <span className="text-xs text-zinc-600 dark:text-zinc-400 block leading-none mb-1">
            Meta anual
          </span>
          <span className="tabular-figures text-xs font-bold text-rose-600 dark:text-rose-400">
            Meta {targetPercentage}%
          </span>
        </div>
      </div>

      <div className="mt-5">
        <div
          role="progressbar"
          aria-valuenow={Math.round(clamped)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progreso de finalización: ${clamped.toFixed(1)} por ciento (${count} de ${total} juegos)`}
          className="relative h-4 w-full rounded-lg bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
          style={{
            WebkitMaskImage:
              "repeating-linear-gradient(to right, #000 0, #000 calc(5% - 3px), transparent calc(5% - 3px), transparent 5%)",
            maskImage:
              "repeating-linear-gradient(to right, #000 0, #000 calc(5% - 3px), transparent calc(5% - 3px), transparent 5%)",
          }}
        >
          <div
            className={cn(
              "progress-bar-fill h-full w-full",
              isOptimal ? "bg-emerald-500" : "bg-rose-500"
            )}
            style={{ transform: `scaleX(${clamped / 100})` }}
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-figures">
          <span>0%</span>
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
            {count} de {total} completados
          </span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
}

export default SegmentedProgressCard;
