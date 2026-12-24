"use client";

import React, { useEffect, useState } from "react";
import { Film, Star, CalendarCheck, Sparkles } from "lucide-react";
import {
  cn,
  formatDate,
  formatRating,
  getPersonalReview,
  getRatingAriaLabel,
} from "@/lib/utils";
import type { MovieItem } from "@/lib/types";

export interface MovieCardProps {
  movie: MovieItem;
  onClick?: () => void;
  className?: string;
  aspectRatio?: "video" | "poster";
}

export function MovieCard({
  movie,
  onClick,
  className,
  aspectRatio = "poster",
}: MovieCardProps) {
  const isWatched =
    movie.status === "Vista" ||
    movie.status === "Visto" ||
    movie.status === "Completada" ||
    movie.status === "Completado";
  const isWatching = movie.status === "Viendo" || movie.status === "En Progreso";

  const review = getPersonalReview(movie);
  const aiPitch = movie.aiEnrichment?.personalizedPitch?.trim() || "";
  const formattedRating = formatRating(movie.rating);
  const completedLabel = formatDate(movie.completionDate ?? movie.completedAt);

  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    setImageError(false);
    setImageLoaded(false);
  }, [movie.posterUrl]);

  const isVideoFrame = aspectRatio === "video";

  return (
    <article
      className={cn(
        "catalog-card group flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 shadow-card hover:border-sky-500/45 dark:hover:border-sky-500/40",
        className
      )}
    >
      <div>
        <div
          className={cn(
            "relative w-full bg-zinc-100 dark:bg-zinc-950 overflow-hidden",
            isVideoFrame ? "aspect-video" : "aspect-[2/3]"
          )}
        >
          {movie.posterUrl && !imageError ? (
            <>
              {!imageLoaded && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-zinc-200/70 dark:bg-zinc-800/70 overflow-hidden"
                >
                  <div className="h-full w-full -translate-x-full animate-[shimmer_1.8s_infinite] motion-reduce:animate-none bg-linear-to-r from-transparent via-white/35 dark:via-white/10 to-transparent" />
                </div>
              )}
              {isVideoFrame && (
                <img
                  src={movie.posterUrl}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover opacity-25 blur-md scale-110 pointer-events-none"
                />
              )}
              <img
                src={movie.posterUrl}
                alt={movie.title}
                loading="lazy"
                decoding="async"
                ref={(img) => {
                  if (!imageLoaded && img?.complete && img.naturalWidth > 0) setImageLoaded(true);
                }}
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageError(true)}
                className={cn(
                  "catalog-card-media relative w-full h-full",
                  isVideoFrame ? "object-contain p-1.5" : "object-cover",
                  imageLoaded ? "opacity-100" : "opacity-0"
                )}
              />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
              <Film className="w-8 h-8 mb-1" aria-hidden="true" />
              <span className="text-xs">Sin póster</span>
            </div>
          )}
        </div>

        <div className="p-3.5 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              className={cn(
                "font-semibold whitespace-nowrap",
                isWatched
                  ? "text-emerald-700 dark:text-emerald-400"
                  : isWatching
                  ? "text-sky-700 dark:text-sky-400"
                  : "text-amber-700 dark:text-amber-400"
              )}
            >
              {movie.status}
            </span>
            {formattedRating && (
              <span
                className="tabular-figures inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap"
                aria-label={getRatingAriaLabel(movie.rating)}
              >
                <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" aria-hidden="true" />
                <span>{formattedRating}</span>
              </span>
            )}
          </div>

          <h3 className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors duration-150 line-clamp-1 tracking-tight">
            <button
              type="button"
              onClick={onClick}
              className="card-action text-left w-full cursor-pointer bg-transparent border-0 p-0 font-[inherit] text-inherit focus-visible:outline-none truncate"
            >
              {movie.title}
            </button>
          </h3>

          {review ? (
            <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 leading-relaxed">
              {review}
            </p>
          ) : aiPitch ? (
            <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed flex items-start gap-1">
              <Sparkles className="w-3 h-3 mt-0.5 shrink-0 text-sky-500" aria-hidden="true" />
              <span className="line-clamp-2">{aiPitch}</span>
            </p>
          ) : (
            <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
              {movie.overview || "Sin sinopsis registrada."}
            </p>
          )}
        </div>
      </div>

      <div className="p-3.5 sm:p-4 pt-0">
        <div className="pt-2.5 border-t border-zinc-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs tabular-figures text-zinc-600 dark:text-zinc-400">
          <span>{movie.year || "Cine"}</span>
          {completedLabel ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 whitespace-nowrap truncate">
              <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {completedLabel}
            </span>
          ) : movie.genres && movie.genres.length > 0 ? (
            <span className="truncate">{movie.genres[0]}</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default MovieCard;
