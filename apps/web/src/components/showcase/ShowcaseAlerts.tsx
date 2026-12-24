"use client";

import React from "react";
import { AlertCircle } from "lucide-react";

export function ShowcaseAlerts({
  syncError,
  onDismissSyncError,
  hasLoadError,
  onRetry,
}: {
  syncError: string | null;
  onDismissSyncError: () => void;
  hasLoadError: boolean;
  onRetry: () => void;
}) {
  if (!syncError && !hasLoadError) return null;

  return (
    <>
      {syncError && (
        <div
          role="alert"
          className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {syncError}
          </span>
          <button
            type="button"
            onClick={onDismissSyncError}
            className="px-2.5 py-1 rounded-lg bg-rose-500/15 font-semibold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {hasLoadError && (
        <div
          role="alert"
          className="mt-4 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            No se pudieron cargar todos los datos de la biblioteca.
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[36px] px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}
    </>
  );
}
