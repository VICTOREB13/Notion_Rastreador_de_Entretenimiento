"use client";

import React, { useEffect, useState } from "react";
import { Clock, Gamepad2, Star, CalendarCheck, Sparkles } from "lucide-react";
import {
  cn,
  formatDate,
  formatHours,
  formatRating,
  getPersonalReview,
  getRatingAriaLabel,
} from "@/lib/utils";
import type { GameItem } from "@/lib/types";

export interface GameCardProps {
  game: GameItem;
  onClick?: () => void;
  className?: string;
}

export function GameCard({ game, onClick, className }: GameCardProps) {
  const playtime = game.playtimeForever || 0;
  const hltb = game.hltbMain || game.hltbCompletionist || null;
  const completionPct = hltb && hltb > 0 ? Math.min(100, (playtime / hltb) * 100) : null;
  const isCompleted = game.status === "Jugado" || game.status === "Completado";
  const isPlaying = game.status === "Jugando" || game.status === "En Progreso";

  const review = getPersonalReview(game);
  const aiPitch = game.aiEnrichment?.personalizedPitch?.trim() || "";
  const formattedRating = formatRating(game.rating);
  const completedLabel = formatDate(game.completionDate ?? game.completedAt);

  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    setImageError(false);
    setImageLoaded(false);
  }, [game.coverUrl]);

  return (
    <article
      className={cn(
        "catalog-card group flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 shadow-card hover:border-rose-500/40 dark:hover:border-rose-500/35",
        className
      )}
    >
      <div>
        <div className="relative aspect-video w-full bg-zinc-100 dark:bg-zinc-950 overflow-hidden">
          {game.coverUrl && !imageError ? (
            <>
              {!imageLoaded && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-zinc-200/70 dark:bg-zinc-800/70 overflow-hidden"
                >
                  <div className="h-full w-full -translate-x-full animate-[shimmer_1.8s_infinite] motion-reduce:animate-none bg-linear-to-r from-transparent via-white/35 dark:via-white/10 to-transparent" />
                </div>
              )}
              <img
                src={game.coverUrl}
                alt={game.title}
                loading="lazy"
                decoding="async"
                ref={(img) => {
                  if (!imageLoaded && img?.complete && img.naturalWidth > 0) setImageLoaded(true);
                }}
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageError(true)}
                className={cn(
                  "catalog-card-media w-full h-full object-cover",
                  imageLoaded ? "opacity-100" : "opacity-0"
                )}
              />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
              <Gamepad2 className="w-8 h-8 mb-1" aria-hidden="true" />
              <span className="text-xs">Sin portada</span>
            </div>
          )}
        </div>

        <div className="p-3.5 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              className={cn(
                "font-semibold whitespace-nowrap",
                isCompleted
                  ? "text-emerald-700 dark:text-emerald-400"
                  : isPlaying
                  ? "text-blue-700 dark:text-blue-400"
                  : "text-amber-700 dark:text-amber-400"
              )}
            >
              {game.status}
            </span>
            {formattedRating && (
              <span
                className="tabular-figures inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap"
                aria-label={getRatingAriaLabel(game.rating)}
              >
                <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" aria-hidden="true" />
                <span>{formattedRating}</span>
              </span>
            )}
          </div>

          <h3 className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors duration-150 line-clamp-1 tracking-tight">
            <button
              type="button"
              onClick={onClick}
              className="card-action text-left w-full cursor-pointer bg-transparent border-0 p-0 font-[inherit] text-inherit focus-visible:outline-none truncate"
            >
              {game.title}
            </button>
          </h3>

          {review ? (
            <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 leading-relaxed">
              {review}
            </p>
          ) : aiPitch ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed flex items-start gap-1">
              <Sparkles className="w-3 h-3 mt-0.5 shrink-0 text-rose-500" aria-hidden="true" />
              <span className="line-clamp-2">{aiPitch}</span>
            </p>
          ) : game.genres && game.genres.length > 0 ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate">
              {game.genres.slice(0, 3).join(" · ")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="p-3.5 sm:p-4 pt-0 space-y-2">
        <div className="pt-2.5 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs tabular-figures">
          <span className="inline-flex items-center gap-1 font-semibold text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" aria-hidden="true" />
            {formatHours(playtime)}
          </span>
          {completedLabel ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 whitespace-nowrap truncate">
              <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {completedLabel}
            </span>
          ) : hltb ? (
            <span className="text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
              HLTB {hltb}h
            </span>
          ) : (
            <span className="text-zinc-600 dark:text-zinc-400 truncate">
              {game.platform || "Steam"}
            </span>
          )}
        </div>

        {completionPct !== null && (
          <div className="w-full h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden" aria-hidden="true">
            <div
              className={cn(
                "progress-bar-fill h-full w-full rounded-full",
                completionPct >= 100 ? "bg-emerald-500" : "bg-rose-500"
              )}
              style={{ transform: `scaleX(${completionPct / 100})` }}
            />
          </div>
        )}
      </div>
    </article>
  );
}

export default GameCard;
