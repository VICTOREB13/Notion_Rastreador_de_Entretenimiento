"use client";

import React from "react";
import { Cpu, Sparkles, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AiEngineCardProps {
  activeModel: string;
  isAiConnected: boolean;
  isPending: boolean;
  successMsg: string | null;
  errorMsg: string | null;
  onTriggerBatch: () => void;
}

export function AiEngineCard({
  activeModel,
  isAiConnected,
  isPending,
  successMsg,
  errorMsg,
  onTriggerBatch,
}: AiEngineCardProps) {
  return (
    <section className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/10 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Cpu className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
              Resúmenes IA
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Modelo configurado en el servidor.
            </p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold",
            isAiConnected
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-500/10 text-amber-800 dark:text-amber-300"
          )}
        >
          <span
            className={cn(
              "w-1.5 h-1.5 rounded-full shrink-0",
              isAiConnected ? "bg-emerald-500" : "bg-amber-500"
            )}
            aria-hidden="true"
          />
          {isAiConnected ? "Activo" : "Sin clave"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900">
          <span className="eyebrow-caps text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-0.5">
            Proveedor
          </span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            Google Gemini
          </span>
        </div>

        <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900">
          <span className="eyebrow-caps text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400 block mb-0.5">
            Modelo
          </span>
          <span className="font-mono text-xs font-medium text-rose-700 dark:text-rose-300 truncate block">
            {activeModel}
          </span>
        </div>
      </div>

      <div className="pt-2 border-t border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100 block text-xs">
            Analizar pendientes
          </span>
          <span className="text-xs text-zinc-600 dark:text-zinc-400">
            Procesa hasta 15 títulos sin resumen.
          </span>
        </div>
        <button
          type="button"
          onClick={onTriggerBatch}
          disabled={isPending || !isAiConnected}
          className={cn(
            "min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold shrink-0 transition-[background-color,transform] duration-150 ease-(--ease-out) cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50",
            isPending || !isAiConnected
              ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 cursor-not-allowed"
              : "bg-rose-600 hover:bg-rose-500 text-white active:scale-[0.97]"
          )}
        >
          {isPending ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Procesando...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ejecutar lote</span>
            </>
          )}
        </button>
      </div>

      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-1.5 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-xs"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-1.5 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
}
