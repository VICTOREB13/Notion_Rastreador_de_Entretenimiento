"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { MorphButton } from "@/components/ui/MorphButton";

export interface KineticManualSyncCardProps {
  title?: string;
  description?: string;
  buttonText?: string;
  badge?: React.ReactNode;
  isPending: boolean;
  successMsg: string | null;
  onTriggerSync: () => void;
}

export function KineticManualSyncCard({
  title = "Steam hacia Notion",
  description = "Envía horas y estado actual hacia tu base de Notion.",
  buttonText = "Enviar",
  badge,
  isPending,
  successMsg,
  onTriggerSync,
}: KineticManualSyncCardProps) {
  return (
    <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">{title}</span>
          {badge}
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          {description}
        </p>
      </div>
      <div className="shrink-0 flex items-center gap-2">
        <MorphButton
          variant="primary"
          size="md"
          isLoading={isPending}
          isSuccess={Boolean(successMsg)}
          successText={successMsg || "Listo"}
          icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
          text={buttonText}
          onClick={onTriggerSync}
        />
      </div>
    </div>
  );
}
