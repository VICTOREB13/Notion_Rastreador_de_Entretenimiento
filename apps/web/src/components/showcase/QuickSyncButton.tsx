"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export interface QuickSyncButtonProps {
  isSyncing: boolean;
  onSync: () => Promise<void>;
  onErrorChange?: (msg: string | null) => void;
}

export function QuickSyncButton({
  isSyncing,
  onSync,
  onErrorChange,
}: QuickSyncButtonProps) {
  const [syncState, setSyncState] = useState<"idle" | "done" | "error">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (isSyncing) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setSyncState("idle");
    onErrorChange?.(null);
    try {
      await onSync();
      setSyncState("done");
      timerRef.current = setTimeout(() => {
        setSyncState("idle");
        timerRef.current = null;
      }, 3000);
    } catch (err) {
      setSyncState("error");
      onErrorChange?.(
        err instanceof Error ? err.message : "No se pudo sincronizar con Notion."
      );
    }
  };

  const label = isSyncing
    ? "Sincronizando"
    : syncState === "done"
    ? "Al día"
    : syncState === "error"
    ? "Reintentar"
    : "Sync Notion";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isSyncing}
      aria-live="polite"
      aria-label="Sincronizar con Notion"
      className={cn(
        "h-10 sm:h-9 flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold border shadow-xs transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out) active:scale-[0.97] disabled:opacity-60 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50",
        syncState === "error"
          ? "bg-rose-50 border-rose-500/40 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
          : "bg-white hover:bg-zinc-100 text-zinc-800 border-zinc-200 hover:border-sky-500/40 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-200 dark:border-white/10 dark:hover:border-sky-500/40"
      )}
    >
      <RefreshCw
        className={cn(
          "w-3.5 h-3.5 shrink-0",
          syncState === "error" ? "text-rose-600 dark:text-rose-400" : "text-sky-600 dark:text-sky-400",
          isSyncing && "animate-spin"
        )}
        aria-hidden="true"
      />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
