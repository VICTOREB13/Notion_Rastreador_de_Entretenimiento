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
  const modelLabel = aiData?.modelUsed || activeModel || null;

  return (
    <section className="mt-6 pt-5 border-t border-zinc-200 dark:border-white/10 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
          <h3 className="eyebrow-caps text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
            Resumen IA
          </h3>
          {modelLabel && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 font-medium">
              {modelLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReEnrich}
          disabled={isEnriching}
          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-100 border border-zinc-200 dark:border-white/10 transition-[background-color,border-color,transform] duration-150 ease-(--ease-out) active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
        >
          <RefreshCw
            className={cn("w-3.5 h-3.5 shrink-0", isEnriching && "animate-spin")}
            aria-hidden="true"
          />
          <span>{isEnriching ? "Analizando..." : "Actualizar"}</span>
        </button>
      </div>

      {enrichmentError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-500/30 text-rose-700 dark:text-red-300 text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-red-400" aria-hidden="true" />
          <span>{enrichmentError}</span>
        </div>
      )}

      {aiData ? (
        <div className="space-y-3">
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/10">
            <p className="prose-notes text-sm text-zinc-800 dark:text-zinc-200">
              {aiData.personalizedPitch}
            </p>
          </div>

          {aiData.vibeTags && aiData.vibeTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow-caps text-xs font-medium text-zinc-600 dark:text-zinc-400 mr-1">
                Tono:
              </span>
              {aiData.vibeTags.map((vibe, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-medium"
                >
                  {vibe}
                </span>
              ))}
            </div>
          )}

          {aiData.thematicTropes && aiData.thematicTropes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow-caps text-xs font-medium text-zinc-600 dark:text-zinc-400 mr-1">
                Temas:
              </span>
              {aiData.thematicTropes.map((trope, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs"
                >
                  {trope}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 text-center text-xs text-zinc-600 dark:text-zinc-400">
          Sin resumen de IA todavía. Pulsa Actualizar para generarlo.
        </div>
      )}
    </section>
  );
}
