"use client";

import React from "react";
import { Activity, Cpu, Server, Database, Gamepad2, Film } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SystemSettingsData } from "@/lib/types";

export interface ServicesTelemetryGridProps {
  telemetry?: Partial<SystemSettingsData>;
}

export function ServicesTelemetryGrid({ telemetry }: ServicesTelemetryGridProps) {
  const formatUptime = (seconds?: number) => {
    if (!seconds) return "0m";
    const mins = Math.floor(seconds / 60);
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) return `${hrs}h ${mins % 60}m`;
    return `${mins}m`;
  };

  const services = [
    {
      label: "API",
      sub: telemetry?.daemonOnline === false ? "Sin respuesta" : "En línea",
      icon: <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />,
      ok: telemetry?.daemonOnline !== false,
    },
    {
      label: "Notion",
      sub: telemetry?.isNotionConnected ? "Conectado" : "Desconectado",
      icon: <Database className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />,
      ok: telemetry?.isNotionConnected,
    },
    {
      label: "Steam",
      sub: telemetry?.isSteamConnected ? "Conectado" : "Desconectado",
      icon: <Gamepad2 className="w-4 h-4 text-sky-600 dark:text-[#66C0F4] shrink-0" aria-hidden="true" />,
      ok: telemetry?.isSteamConnected,
    },
    {
      label: "RAWG",
      sub: telemetry?.isRawgConnected ? "Conectado" : "En espera",
      icon: <Gamepad2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />,
      ok: telemetry?.isRawgConnected,
    },
    {
      label: "TMDB",
      sub: telemetry?.isTmdbConnected ? "Conectado" : "Desconectado",
      icon: <Film className="w-4 h-4 text-[#0284c7] dark:text-[#01B4E4] shrink-0" aria-hidden="true" />,
      ok: telemetry?.isTmdbConnected,
    },
    {
      label: "Gemini IA",
      sub: telemetry?.activeModel || (telemetry ? "Gemini" : "Cargando..."),
      icon: <Cpu className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />,
      ok: telemetry?.isGeminiConnected,
    },
  ];

  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="eyebrow-caps text-xs uppercase tracking-wider text-zinc-600 dark:text-zinc-400 font-bold flex items-center gap-1.5">
          <Server className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
          Conexiones
        </h3>
        <span className="tabular-figures text-xs text-zinc-600 dark:text-zinc-400">
          Activo: {formatUptime(telemetry?.uptime)}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {services.map((svc) => (
          <div
            key={svc.label}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/80 border border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              {svc.icon}
              <div className="min-w-0">
                <span className="block font-semibold text-zinc-900 dark:text-zinc-100 text-xs truncate">
                  {svc.label}
                </span>
                <span className="block text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                  {svc.sub}
                </span>
              </div>
            </div>
            <span
              className={cn(
                "w-2 h-2 rounded-full shrink-0",
                svc.ok ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"
              )}
              aria-label={svc.ok ? "Conectado" : "Sin conexión"}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
