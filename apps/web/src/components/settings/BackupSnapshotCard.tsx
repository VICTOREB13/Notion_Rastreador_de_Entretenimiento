"use client";

import React from "react";
import { Database, Download } from "lucide-react";

export function BackupSnapshotCard({ downloadUrl }: { downloadUrl: string }) {
  return (
    <section className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
          <Database className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
            Respaldo JSON
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Copia local de juegos, películas y notas.
          </p>
        </div>
      </div>

      <a
        href={downloadUrl}
        download="notion-entertainment-backup.json"
        className="min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 hover:border-sky-500/40 text-zinc-900 dark:text-white transition-[border-color,color,transform] duration-150 active:scale-[0.97] shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
        <span>Descargar</span>
      </a>
    </section>
  );
}
