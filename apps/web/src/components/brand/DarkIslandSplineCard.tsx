"use client";

import React, { useState, useMemo, useId } from "react";
import { Flame, Activity } from "lucide-react";
import { SpringSegmentedControl } from "@/components/ui/SpringSegmentedControl";
import { cn, formatHours } from "@/lib/utils";

export interface SplineDataPoint {
  label: string;
  value: number;
}

export interface DarkIslandSplineCardProps {
  title?: string;
  totalHours?: number;
  streakDays?: number;
  dataPoints?: SplineDataPoint[];
  isLoading?: boolean;
  timeRange?: "7D" | "30D" | "90D";
  onTimeRangeChange?: (range: "7D" | "30D" | "90D") => void;
  className?: string;
}

export function DarkIslandSplineCard({
  title = "Ritmo de juego",
  totalHours = 0,
  streakDays = 0,
  dataPoints = [],
  isLoading = false,
  timeRange: controlledTimeRange,
  onTimeRangeChange,
  className,
}: DarkIslandSplineCardProps) {
  const [internalTimeRange, setInternalTimeRange] = useState<"7D" | "30D" | "90D">("30D");
  const currentTimeRange = controlledTimeRange ?? internalTimeRange;

  const handleTimeRangeChange = (newRange: "7D" | "30D" | "90D") => {
    setInternalTimeRange(newRange);
    onTimeRangeChange?.(newRange);
  };

  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const strokeGradId = `${uid}-splineStroke`;
  const areaGradId = `${uid}-splineArea`;
  const tooltipId = `${uid}-splineTooltip`;

  const safeData = useMemo(
    () => (Array.isArray(dataPoints) ? dataPoints : []),
    [dataPoints]
  );

  const hasData = safeData.length > 0;

  const { points, splinePath, areaPath, width, height, padX, padY } = useMemo(() => {
    const w = 500;
    const h = 164;
    const px = 20;
    const py = 20;

    if (safeData.length === 0) {
      return { points: [], splinePath: "", areaPath: "", width: w, height: h, padX: px, padY: py };
    }

    const values = safeData.map((d) => Number(d?.value) || 0);
    const max = Math.max(...values, 1);

    if (safeData.length === 1) {
      const val = Number(safeData[0]?.value) || 0;
      const y = h - py - (val / max) * (h - 2 * py);
      const pt = { x: w / 2, y, label: safeData[0]?.label || "", value: val };
      const sp = `M ${px} ${y.toFixed(1)} L ${(w - px).toFixed(1)} ${y.toFixed(1)}`;
      const ap = `${sp} L ${(w - px).toFixed(1)} ${h - py} L ${px} ${h - py} Z`;
      return { points: [pt], splinePath: sp, areaPath: ap, width: w, height: h, padX: px, padY: py };
    }

    const denom = safeData.length - 1;
    const mapped = safeData.map((d, i) => {
      const val = Number(d?.value) || 0;
      const x = px + (i / denom) * (w - 2 * px);
      const y = h - py - (val / max) * (h - 2 * py);
      return { x, y, label: d?.label || "", value: val };
    });

    let sp = `M ${mapped[0].x} ${mapped[0].y}`;
    for (let i = 0; i < mapped.length - 1; i++) {
      const p0 = mapped[i === 0 ? 0 : i - 1];
      const p1 = mapped[i];
      const p2 = mapped[i + 1];
      const p3 = mapped[i + 2 >= mapped.length ? i + 1 : i + 2];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      sp += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }

    const last = mapped[mapped.length - 1];
    const first = mapped[0];
    const ap = `${sp} L ${last.x} ${h - py} L ${first.x} ${h - py} Z`;

    return { points: mapped, splinePath: sp, areaPath: ap, width: w, height: h, padX: px, padY: py };
  }, [safeData]);

  const activePoint = activeIdx !== null ? points[activeIdx] : null;
  const maxPoint = useMemo(
    () => points.reduce<{ label: string; value: number } | null>((best, pt) => (!best || pt.value > best.value ? pt : best), null),
    [points]
  );

  return (
    <div
      className={cn(
        "h-full flex flex-col justify-between bg-white dark:bg-[#111113] border-zinc-200 dark:border-white/10 text-zinc-900 dark:text-zinc-100 rounded-2xl p-5 sm:p-6 shadow-card border relative overflow-hidden",
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="eyebrow-caps text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              {title}
            </h3>
            {streakDays > 0 && (
              <span className="tabular-figures inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                <Flame className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                {streakDays} {streakDays === 1 ? "día" : "días"}
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-extrabold font-display tabular-figures text-zinc-900 dark:text-zinc-100 tracking-tight">
              {formatHours(totalHours)}
            </span>
            <span className="text-xs text-zinc-600 dark:text-zinc-400 font-medium">
              en el periodo
            </span>
          </div>
        </div>

        <div className="shrink-0 self-start sm:self-auto">
          <SpringSegmentedControl
            options={["7D", "30D", "90D"]}
            value={currentTimeRange}
            onChange={(val) => handleTimeRangeChange(val as "7D" | "30D" | "90D")}
            size="sm"
            ariaLabel="Rango de tiempo del gráfico"
          />
        </div>
      </div>

      {isLoading ? (
        <div
          className="mt-4 h-40 rounded-xl bg-zinc-100 dark:bg-zinc-900 overflow-hidden relative"
          role="status"
          aria-label="Cargando ritmo de juego"
        >
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.8s_infinite] motion-reduce:animate-none bg-linear-to-r from-transparent via-white/40 dark:via-white/10 to-transparent" />
        </div>
      ) : !hasData ? (
        <div className="mt-4 flex-1 min-h-36 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/10 flex flex-col items-center justify-center gap-1.5 text-center p-4">
          <Activity className="w-5 h-5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Sin sesiones en este periodo
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Las horas aparecerán cuando registres partidas.
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-col justify-end flex-1">
          <p className="sr-only">
            Ritmo de juego en los últimos {currentTimeRange}: {formatHours(totalHours)} en total
            {maxPoint ? `, pico de ${formatHours(maxPoint.value)} el ${maxPoint.label}` : ""}.
          </p>

          <div className="relative select-none" onKeyDown={(e) => { if (e.key === "Escape") setActiveIdx(null); }}>
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="group" aria-label="Gráfico de horas jugadas">
              <defs>
                <linearGradient id={strokeGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#71717A" />
                  <stop offset="65%" stopColor="#EF4444" />
                  <stop offset="100%" stopColor="#DC2626" />
                </linearGradient>
                <linearGradient id={areaGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#EF4444" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                </linearGradient>
              </defs>

              <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" className="text-zinc-200 dark:text-zinc-800" />
              <line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke="currentColor" strokeDasharray="3 3" strokeWidth="1" className="text-zinc-200 dark:text-zinc-800" />

              <path d={areaPath} fill={`url(#${areaGradId})`} />
              <path d={splinePath} fill="none" stroke={`url(#${strokeGradId})`} strokeWidth="2.5" strokeLinecap="round" />

              {points.map((pt, i) => {
                const isActive = activeIdx === i;
                return (
                  <g
                    key={`pt-${i}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${pt.label}: ${formatHours(pt.value)}`}
                    aria-describedby={isActive ? tooltipId : undefined}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setActiveIdx(i)}
                    onMouseLeave={() => setActiveIdx(null)}
                    onFocus={() => setActiveIdx(i)}
                    onBlur={() => setActiveIdx(null)}
                    onPointerDown={() => setActiveIdx(i)}
                  >
                    <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 6 : 3.5}
                      fill={isActive ? "#FFFFFF" : "#EF4444"}
                      stroke="currentColor"
                      strokeWidth="2"
                      className={cn(
                        "transition-[r,fill,color] duration-150 ease-(--ease-out)",
                        isActive ? "text-rose-600" : "text-white dark:text-[#111113]"
                      )}
                    />
                  </g>
                );
              })}
            </svg>

            {activePoint && (
              <div
                id={tooltipId}
                role="tooltip"
                className="pointer-events-none absolute top-0 left-0 will-change-transform"
                style={{
                  transform: `translate3d(calc(${(activePoint.x / width) * 100}% - 50%), -4px, 0)`,
                }}
              >
                <div className="tabular-figures bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold px-2.5 py-1 rounded-lg shadow-floating whitespace-nowrap">
                  {activePoint.label}: {formatHours(activePoint.value)}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-figures mt-2 px-1">
            {(() => {
              const step = Math.max(1, Math.ceil(points.length / 7));
              const ticks = points.filter((_, i) => i % step === 0 || i === points.length - 1);
              return ticks.map((pt, i) => {
                const showOnMobile = i === 0 || i === ticks.length - 1 || i === Math.floor(ticks.length / 2);
                return (
                  <span
                    key={`${pt.label}-${i}`}
                    className={cn(
                      "whitespace-nowrap text-center",
                      !showOnMobile && "hidden sm:inline"
                    )}
                  >
                    {pt.label}
                  </span>
                );
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

export default DarkIslandSplineCard;
