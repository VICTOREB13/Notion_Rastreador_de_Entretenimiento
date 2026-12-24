"use client";

import React, { useState, useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { DialogModal } from "@/components/ui/DialogModal";
import {
  useSystemSettingsQuery,
  useTriggerSyncMutation,
  useSyncNotionMutation,
  useBatchEnrichMutation,
} from "@/lib/hooks";
import { getBackupDownloadUrl } from "@/lib/api";
import { ServicesTelemetryGrid } from "./ServicesTelemetryGrid";
import { KineticManualSyncCard } from "./KineticManualSyncCard";
import { AiEngineCard } from "./AiEngineCard";
import { BackupSnapshotCard } from "./BackupSnapshotCard";
import { ThemeSelectorSection } from "./ThemeSelectorSection";

export interface TelemetryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TelemetryModal({ isOpen, onClose }: TelemetryModalProps) {
  const { data: telemetry } = useSystemSettingsQuery();
  const syncMutation = useTriggerSyncMutation();
  const notionSyncMutation = useSyncNotionMutation();
  const batchEnrichMutation = useBatchEnrichMutation();

  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [notionSuccessMsg, setNotionSuccessMsg] = useState<string | null>(null);
  const [notionErrorMsg, setNotionErrorMsg] = useState<string | null>(null);
  const [batchSuccessMsg, setBatchSuccessMsg] = useState<string | null>(null);
  const [batchErrorMsg, setBatchErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSyncSuccessMsg(null);
      setSyncErrorMsg(null);
      setNotionSuccessMsg(null);
      setNotionErrorMsg(null);
      setBatchSuccessMsg(null);
      setBatchErrorMsg(null);
    }
  }, [isOpen]);

  const handleTriggerSync = async () => {
    setSyncSuccessMsg(null);
    setSyncErrorMsg(null);
    try {
      const res = await syncMutation.mutateAsync();
      const gamesCount = (res?.data?.games?.updatedNotion ?? 0) + (res?.data?.games?.createdNotion ?? 0);
      const moviesCount = res?.data?.movies?.moviesEnriched ?? 0;
      setSyncSuccessMsg(`Listo (${gamesCount} juegos, ${moviesCount} películas)`);
    } catch (err) {
      setSyncErrorMsg(err instanceof Error ? err.message : "No se pudo enviar a Notion.");
    }
  };

  const handleTriggerNotionSync = async () => {
    setNotionSuccessMsg(null);
    setNotionErrorMsg(null);
    try {
      const res = await notionSyncMutation.mutateAsync();
      const gamesUpdated =
        (res?.data?.games?.gamesUpdated ?? res?.data?.games?.updated ?? 0) +
        (res?.data?.games?.gamesCreated ?? res?.data?.games?.created ?? 0);
      const moviesUpdated =
        (res?.data?.movies?.moviesUpdated ?? res?.data?.movies?.updated ?? 0) +
        (res?.data?.movies?.moviesCreated ?? res?.data?.movies?.created ?? 0);
      const gamesProcessed = res?.data?.games?.gamesProcessed ?? res?.data?.games?.processed ?? 0;
      const moviesProcessed = res?.data?.movies?.moviesProcessed ?? res?.data?.movies?.processed ?? 0;

      if (gamesUpdated > 0 || moviesUpdated > 0) {
        setNotionSuccessMsg(`Actualizado (${gamesUpdated} juegos, ${moviesUpdated} películas)`);
      } else {
        setNotionSuccessMsg(`Al día (${gamesProcessed} juegos, ${moviesProcessed} películas)`);
      }
    } catch (err) {
      setNotionErrorMsg(err instanceof Error ? err.message : "No se pudo traer datos de Notion.");
    }
  };

  const handleTriggerBatchEnrich = async () => {
    setBatchSuccessMsg(null);
    setBatchErrorMsg(null);
    try {
      const res = await batchEnrichMutation.mutateAsync({
        limit: 15,
        delayMs: 800,
        targetType: "ALL",
        force: false,
      });
      setBatchSuccessMsg(
        `Procesados: ${res.processed}, correctos: ${res.success}${
          res.errors > 0 ? `, errores: ${res.errors}` : ""
        }`
      );
    } catch (err) {
      setBatchErrorMsg(err instanceof Error ? err.message : "No se pudo procesar el lote IA.");
    }
  };

  const activeModel = telemetry?.activeModel || "gemini-2.5-flash";
  const isAiConnected = Boolean(telemetry?.isGeminiConnected);

  return (
    <DialogModal
      isOpen={isOpen}
      onClose={onClose}
      title="Sistema"
      subtitle="Estado de conexiones, sincronización con Notion y respaldo local."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5 text-xs">
        <ServicesTelemetryGrid telemetry={telemetry} />

        <div className="space-y-3">
          <div className="space-y-1.5">
            <KineticManualSyncCard
              title="Steam hacia Notion"
              description="Sube horas y estado actual de Steam a Notion."
              buttonText="Enviar a Notion"
              isPending={syncMutation.isPending}
              successMsg={syncSuccessMsg}
              onTriggerSync={handleTriggerSync}
            />
            {syncErrorMsg && (
              <div
                role="alert"
                className="flex items-center gap-1.5 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{syncErrorMsg}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <KineticManualSyncCard
              title="Notion hacia la app"
              description="Trae cambios de Notion a la biblioteca local."
              buttonText="Traer de Notion"
              isPending={notionSyncMutation.isPending}
              successMsg={notionSuccessMsg}
              onTriggerSync={handleTriggerNotionSync}
            />
            {notionErrorMsg && (
              <div
                role="alert"
                className="flex items-center gap-1.5 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{notionErrorMsg}</span>
              </div>
            )}
          </div>
        </div>

        <AiEngineCard
          activeModel={activeModel}
          isAiConnected={isAiConnected}
          isPending={batchEnrichMutation.isPending}
          successMsg={batchSuccessMsg}
          errorMsg={batchErrorMsg}
          onTriggerBatch={handleTriggerBatchEnrich}
        />

        <BackupSnapshotCard downloadUrl={getBackupDownloadUrl()} />
        <ThemeSelectorSection />

        <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-5 py-2 rounded-xl text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 transition-colors duration-150 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </DialogModal>
  );
}

export default TelemetryModal;
