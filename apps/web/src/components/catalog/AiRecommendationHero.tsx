"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, ArrowRight, Film, Gamepad2, Star, Clock, CalendarCheck } from "lucide-react";
import { SpotlightCard } from "../brand/SpotlightCard";
import { ShinyText } from "../brand/ShinyText";
import {
  cn,
  formatDate,
  formatHours,
  formatRating,
  getPersonalReview,
  getRatingAriaLabel,
} from "@/lib/utils";
import type { GameItem, MovieItem } from "@/lib/types";

export interface AiRecommendationHeroProps {
  game?: GameItem | null;
  movie?: MovieItem | null;
  item?: GameItem | MovieItem | null;
  itemType?: "GAME" | "MOVIE";
  onSelectGame?: (game: GameItem) => void;
  onSelectItem?: (item: GameItem | MovieItem, type: "GAME" | "MOVIE") => void;
  className?: string;
}

export function AiRecommendationHero({
  game,
  movie,
  item,
  itemType,
  onSelectGame,
  onSelectItem,
  className,
}: AiRecommendationHeroProps) {
  const activeItem = item || game || movie || null;
  const isMovie = itemType === "MOVIE" || Boolean(movie && !game && !item);
  const type: "GAME" | "MOVIE" = isMovie ? "MOVIE" : "GAME";

  const gameItem = !isMovie ? (activeItem as GameItem | null) : null;
  const movieItem = isMovie ? (activeItem as MovieItem | null) : null;
  const coverImage = isMovie ? movieItem?.posterUrl : gameItem?.coverUrl;

  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [coverImage]);

  if (!activeItem) return null;

  const aiData = activeItem.aiEnrichment;
  const personalReview = getPersonalReview(activeItem);
  const aiPitch = aiData?.personalizedPitch?.trim() || "";
  const formattedRating = formatRating(activeItem.rating);
  const completedLabel = formatDate(activeItem.completionDate ?? activeItem.completedAt);
  const vibeTags = (aiData?.vibeTags || []).slice(0, 3);

  const handleSelect = () => {
    if (onSelectItem) {
      onSelectItem(activeItem, type);
    } else if (onSelectGame && !isMovie && gameItem) {
      onSelectGame(gameItem);
    }
  };

  return (
    <SpotlightCard
      as="article"
      spotlightColor={isMovie ? "rgba(1, 180, 228, 0.08)" : "rgba(239, 68, 68, 0.08)"}
      className={cn(
        "catalog-card group p-5 sm:p-7 border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113]",
        isMovie
          ? "hover:border-sky-500/40 dark:hover:border-sky-500/35"
          : "hover:border-rose-500/40 dark:hover:border-rose-500/35",
        className
      )}
    >
      <div className="relative z-10 flex flex-col md:flex-row gap-6 md:items-center">
        <div
          className={cn(
            "shrink-0 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-white/10",
            isMovie ? "w-32 sm:w-36 aspect-[2/3]" : "w-full md:w-72 lg:w-80 aspect-video"
          )}
        >
          {coverImage && !imageError ? (
            <img
              src={coverImage}
              alt={activeItem.title}
              decoding="async"
              onError={() => setImageError(true)}
              className="catalog-card-media w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-zinc-500 dark:text-zinc-400">
              {isMovie ? <Film className="w-8 h-8" aria-hidden="true" /> : <Gamepad2 className="w-8 h-8" aria-hidden="true" />}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold border",
                isMovie
                  ? "bg-sky-500/10 border-sky-500/25 text-sky-700 dark:text-sky-300"
                  : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
              )}
            >
              {isMovie ? <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span>{aiPitch ? "Resumen IA destacado" : "Destacado"}</span>
            </span>

            {aiData?.modelUsed && (
              <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                {aiData.modelUsed}
              </span>
            )}

            {formattedRating && (
              <span
                className="tabular-figures inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-semibold"
                aria-label={getRatingAriaLabel(activeItem.rating)}
              >
                <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" aria-hidden="true" />
                {formattedRating}
              </span>
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold font-display text-zinc-900 dark:text-zinc-100 tracking-tight flex items-baseline flex-wrap gap-2">
            <ShinyText>{activeItem.title}</ShinyText>
            {isMovie && movieItem?.year && (
              <span className="tabular-figures text-base font-medium text-zinc-600 dark:text-zinc-400">
                ({movieItem.year})
              </span>
            )}
          </h2>

          {personalReview && (
            <p className="prose-notes text-sm sm:text-base text-zinc-800 dark:text-zinc-200 line-clamp-2">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">Mi opinión: </span>
              {personalReview}
            </p>
          )}

          <p className="prose-notes text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
            {aiPitch ||
              (isMovie
                ? movieItem?.overview || "Película destacada de tu biblioteca."
                : "Título destacado de tu biblioteca.")}
          </p>

          <div className="flex flex-wrap items-center gap-3 text-xs tabular-figures text-zinc-600 dark:text-zinc-400">
            {!isMovie && gameItem && (
              <span className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-zinc-200">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {formatHours(gameItem.playtimeForever)}
              </span>
            )}
            {completedLabel && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {completedLabel}
              </span>
            )}
            {vibeTags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {(onSelectItem || onSelectGame) && (
          <button
            type="button"
            onClick={handleSelect}
            className={cn(
              "card-action self-start md:self-center shrink-0 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white font-semibold text-sm shadow-xs active:scale-[0.97] transition-[background-color,transform] duration-150 ease-(--ease-out) cursor-pointer focus-visible:outline-none",
              isMovie
                ? "bg-sky-600 hover:bg-sky-500"
                : "bg-rose-600 hover:bg-rose-500"
            )}
          >
            <span>Ver ficha</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        )}
      </div>
    </SpotlightCard>
  );
}

export default AiRecommendationHero;
