"use client";

import React from "react";
import { Sparkles, RefreshCw, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AIEnrichmentData } from "@/lib/types";

export interface ItemAiAnalysisSectionProps {
  aiData?: AIEnrichmentData | null;
  activeModel?: string;
  isEnriching: boolean;
  enrichmentError: string | null;
  onReEnrich: () => void;
}

export function ItemAiAnalysisSection({
  aiData,
  activeModel,
  isEnriching,
  enrichmentError,
  onReEnrich,
}: ItemAiAnalysisSectionProps) {
  return (
    <div className="mt-6 p-5 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-white/10">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-500 dark:text-rose-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">
            Análisis Contextual de IA
          </h2>
          {activeModel && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-semibold">
              {activeModel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReEnrich}
          disabled={isEnriching}
          className="group flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200 border border-zinc-200 hover:border-rose-500/30 dark:border-white/10 dark:hover:border-rose-500/30 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-50 disabled:pointer-events-none cursor-pointer shadow-2xs"
        >
          <RefreshCw
            className={cn(
              "w-3 h-3 group-hover:rotate-180 transition-transform duration-500",
              isEnriching && "animate-spin"
            )}
          />
          <span>{isEnriching ? "Analizando..." : "Re-analizar con IA"}</span>
        </button>
      </div>

      {enrichmentError && (
        <div className="mb-3 p-3 rounded-lg bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-500/30 text-rose-700 dark:text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-red-400" />
          <span>{enrichmentError}</span>
        </div>
      )}

      {aiData ? (
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-lg bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/5">
            <span className="text-[11px] font-mono text-rose-600 dark:text-rose-400 font-semibold block mb-1">
              ¿Por qué experimentarlo hoy?
            </span>
            <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed italic">
              "{aiData.personalizedPitch}"
            </p>
          </div>

          {aiData.vibeTags && aiData.vibeTags.length > 0 && (
            <div>
              <span className="text-[10px] font-mono uppercase text-zinc-400 dark:text-zinc-500 block mb-1.5">
                Vibe Tags
              </span>
              <div className="flex flex-wrap gap-1.5">
                {aiData.vibeTags.map((vibe, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/20 text-rose-600 dark:text-rose-300 text-[11px]"
                  >
                    {vibe}
                  </span>
                ))}
              </div>
            </div>
          )}

          {aiData.thematicTropes && aiData.thematicTropes.length > 0 && (
            <div>
              <span className="text-[10px] font-mono uppercase text-zinc-400 dark:text-zinc-500 block mb-1.5">
                Tropos y Elementos Narrativos
              </span>
              <div className="flex flex-wrap gap-1.5">
                {aiData.thematicTropes.map((trope, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-white/5 text-[11px]"
                  >
                    {trope}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-4 text-xs text-zinc-500 dark:text-zinc-400">
          <p>Este título aún no cuenta con análisis estructurado de Gemini.</p>
          <p className="mt-1 text-zinc-400 dark:text-zinc-500">
            Haz clic en "Re-analizar con IA" para generar pitch, vibe y tropos.
          </p>
        </div>
      )}
    </div>
  );
}
