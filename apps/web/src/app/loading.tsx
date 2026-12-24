import React from "react";
import Image from "next/image";

export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#09090B] flex flex-col items-center justify-center p-6 text-zinc-900 dark:text-zinc-100 select-none">
      <div className="flex flex-col items-center gap-6 max-w-sm text-center">
        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-rose-500/40 shadow-card">
          <Image
            src="/brand/ve-isotipo-red.svg"
            alt="Victor Engineer Isotipo"
            width={72}
            height={72}
            priority
            unoptimized
            className="h-12 w-auto object-contain"
          />
        </div>

        <div>
          <span className="eyebrow-caps text-xs uppercase tracking-widest text-zinc-600 dark:text-zinc-400 font-semibold block mb-1">
            Biblioteca personal
          </span>
          <h2 className="text-xl sm:text-2xl font-bold font-display tracking-tight text-zinc-900 dark:text-white">
            Rastreador de Entretenimiento
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
            Cargando biblioteca...
          </p>
        </div>

        <div
          className="w-48 h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden relative"
          role="progressbar"
          aria-label="Cargando aplicación"
          aria-busy="true"
        >
          <div className="h-full bg-linear-to-r from-transparent via-rose-500 to-transparent rounded-full animate-[shiny-text-shimmer_1.4s_infinite_linear] motion-reduce:animate-none w-full" />
        </div>
      </div>
    </div>
  );
}
