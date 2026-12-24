"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  ExternalLink,
  Star,
  CalendarCheck,
  Calendar,
  Clock,
  MessageSquare,
  Film,
  Gamepad2,
} from "lucide-react";
import {
  cn,
  formatDate,
  formatHours,
  formatRating,
  getPersonalReview,
  getRatingAriaLabel,
  safeExternalUrl,
} from "@/lib/utils";
import type { GameItem, MovieItem, AIEnrichmentData } from "@/lib/types";
import {
  useGameDetailQuery,
  useMovieDetailQuery,
  useEnrichGameMutation,
  useEnrichMovieMutation,
  useSystemSettingsQuery,
} from "@/lib/hooks";
import { DialogModal } from "@/components/ui/DialogModal";
import { ItemAiAnalysisSection } from "./ItemAiAnalysisSection";
import { ItemHltbProgress } from "./ItemHltbProgress";

export interface ItemDetailModalProps {
  item: GameItem | MovieItem | null;
  type: "GAME" | "MOVIE" | null;
  onClose: () => void;
}

export function ItemDetailModal({ item, type, onClose }: ItemDetailModalProps) {
  const [enrichmentError, setEnrichmentError] = useState<string | null>(null);
  const [localEnrichment, setLocalEnrichment] = useState<AIEnrichmentData | null>(null);
  const [imageError, setImageError] = useState(false);

  const isGame = type === "GAME";
  const { data: freshGame } = useGameDetailQuery(isGame && item ? item.id : null);
  const { data: freshMovie } = useMovieDetailQuery(!isGame && item ? item.id : null);
  const { data: telemetry } = useSystemSettingsQuery();
  const enrichGameMutation = useEnrichGameMutation();
  const enrichMovieMutation = useEnrichMovieMutation();

  const isOpen = Boolean(item && type);
  const currentItem = item ? (isGame ? freshGame : freshMovie) || item : null;
  const game = isGame && currentItem ? (currentItem as GameItem) : null;
  const movie = !isGame && currentItem ? (currentItem as MovieItem) : null;
  const coverImage = isGame ? game?.coverUrl : movie?.posterUrl;

  useEffect(() => {
    setEnrichmentError(null);
    setLocalEnrichment(null);
  }, [item?.id]);

  useEffect(() => {
    setImageError(false);
  }, [item?.id, coverImage]);

  const aiData = localEnrichment || currentItem?.aiEnrichment;
  const isEnriching = enrichGameMutation.isPending || enrichMovieMutation.isPending;
  const genres =
    (isGame && game?.notionGenres?.length ? game.notionGenres : currentItem?.genres) || [];
  const personalReview = getPersonalReview(currentItem);
  const formattedRating = formatRating(currentItem?.rating);
  const startLabel = formatDate(currentItem?.startDate);
  const completionLabel = formatDate(currentItem?.completionDate ?? currentItem?.completedAt);
  const externalHref = safeExternalUrl(movie?.wikiUrl || game?.link);

  const handleReEnrich = async () => {
    if (!currentItem) return;
    setEnrichmentError(null);
    try {
      const mutation = isGame ? enrichGameMutation : enrichMovieMutation;
      const res = await mutation.mutateAsync({ id: currentItem.id, options: { force: true } });
      if (res?.data?.enrichment) setLocalEnrichment(res.data.enrichment);
    } catch (err) {
      setEnrichmentError(err instanceof Error ? err.message : "No se pudo generar el resumen IA.");
    }
  };

  return (
    <DialogModal
      isOpen={isOpen}
      onClose={onClose}
      hideHeader
      ariaLabel={currentItem?.title || "Detalle del título"}
      maxWidth="max-w-2xl"
      className="bg-white dark:bg-[#111113] border-zinc-200 dark:border-white/10 shadow-floating max-h-[90vh]"
      contentClassName="relative p-5 sm:p-7 space-y-0 text-zinc-900 dark:text-zinc-100"
    >
      {currentItem && (
        <>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha"
            className="absolute top-3.5 right-3.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white transition-[background-color,color,transform] duration-150 cursor-pointer z-20 active:scale-[0.97] min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className={cn("flex flex-col gap-5 pr-10", !isGame && "sm:flex-row sm:items-start")}>
            <div
              className={cn(
                "shrink-0 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-white/10",
                isGame ? "w-full aspect-video" : "w-36 sm:w-44 aspect-[2/3]"
              )}
            >
              {coverImage && !imageError ? (
                <img
                  src={coverImage}
                  alt={currentItem.title}
                  decoding="async"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-zinc-600 dark:text-zinc-400 text-xs">
                  {isGame ? <Gamepad2 className="w-7 h-7" aria-hidden="true" /> : <Film className="w-7 h-7" aria-hidden="true" />}
                  <span>Sin imagen</span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                  {currentItem.status}
                </span>
                {movie?.tmdbId && (
                  <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                    TMDB {movie.tmdbId}
                  </span>
                )}
                {game?.steamAppId && (
                  <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                    Steam {game.steamAppId}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-2xl font-bold font-display tracking-tight text-zinc-900 dark:text-white leading-tight">
                    {currentItem.title}
                  </h2>
                  {formattedRating && (
                    <div
                      className="tabular-figures mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25"
                      aria-label={getRatingAriaLabel(currentItem.rating)}
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" aria-hidden="true" />
                      <span>{formattedRating}</span>
                    </div>
                  )}
                </div>

                {externalHref && (
                  <a
                    href={externalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/15 transition-[background-color,transform] duration-150 active:scale-[0.97]"
                  >
                    <span>{externalHref.includes("wikipedia.org") ? "Wikipedia" : "Abrir enlace"}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs tabular-figures text-zinc-600 dark:text-zinc-400">
                {isGame && game?.platform && (
                  <span className="font-semibold text-rose-700 dark:text-rose-400">{game.platform}</span>
                )}
                {isGame && (
                  <span className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-zinc-200">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {formatHours(game?.playtimeForever)}
                  </span>
                )}
                {!isGame && movie?.year && <span>Año {movie.year}</span>}
                {startLabel && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Inicio: {startLabel}
                  </span>
                )}
                {completionLabel && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                    <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {isGame ? "Culminado" : "Vista"}: {completionLabel}
                  </span>
                )}
              </div>

              {genres.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {genres.map((genre, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {isGame && (
            <ItemHltbProgress
              hltbMain={game?.hltbMain}
              hltbCompletionist={game?.hltbCompletionist}
              playtime={game?.playtimeForever || 0}
            />
          )}

          {personalReview && (
            <section className="mt-6 space-y-1.5">
              <h3 className="eyebrow-caps flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Mi opinión
              </h3>
              <p className="prose-notes text-sm sm:text-base text-zinc-800 dark:text-zinc-200 whitespace-pre-line p-4 rounded-xl bg-amber-500/8 dark:bg-amber-950/20 border border-amber-500/25">
                {personalReview}
              </p>
            </section>
          )}

          {movie?.overview && (
            <section className="mt-5 space-y-1.5">
              <h3 className="eyebrow-caps text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
                Sinopsis oficial
              </h3>
              <p className="prose-notes text-sm text-zinc-700 dark:text-zinc-300">
                {movie.overview}
              </p>
            </section>
          )}

          <ItemAiAnalysisSection
            aiData={aiData}
            activeModel={telemetry?.activeModel}
            isEnriching={isEnriching}
            enrichmentError={enrichmentError}
            onReEnrich={handleReEnrich}
          />
        </>
      )}
    </DialogModal>
  );
}

export default ItemDetailModal;
