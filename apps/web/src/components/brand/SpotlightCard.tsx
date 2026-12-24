"use client";

import React, { useRef, useState, useEffect } from "react";
import { cn } from "@/lib/utils";

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLElement> {
  children?: React.ReactNode;
  spotlightColor?: string;
  spotlightSize?: number;
  as?: "article" | "div";
  className?: string;
}

export function SpotlightCard({
  children,
  className,
  spotlightColor,
  spotlightSize = 360,
  as: Component = "article",
  onClick,
  ...props
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement & HTMLElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      setReducedMotion(mediaQuery.matches);
      const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mediaQuery.addEventListener("change", handler);
      return () => mediaQuery.removeEventListener("change", handler);
    }
  }, []);

  const updateCoords = (e: React.PointerEvent<HTMLElement>) => {
    if (reducedMotion || e.pointerType === "touch" || !cardRef.current) return false;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    cardRef.current.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
    return true;
  };

  const activeColor = spotlightColor || "rgba(239, 68, 68, 0.08)";

  return (
    <Component
      ref={cardRef}
      onPointerMove={updateCoords}
      onPointerEnter={(e) => {
        if (updateCoords(e)) setIsHovered(true);
      }}
      onPointerLeave={() => setIsHovered(false)}
      onPointerCancel={() => setIsHovered(false)}
      onClick={onClick}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] text-zinc-900 dark:text-zinc-100 shadow-card transition-[border-color,box-shadow,transform] duration-200 ease-(--ease-out)",
        className
      )}
      {...props}
    >
      {!reducedMotion && (
        <div
          className="pointer-events-none absolute -inset-px transition-opacity duration-250 ease-(--ease-out) z-10"
          style={{
            opacity: isHovered ? 1 : 0,
            background: `radial-gradient(${spotlightSize}px circle at var(--mouse-x, -999px) var(--mouse-y, -999px), ${activeColor}, transparent 70%)`,
          }}
          aria-hidden="true"
        />
      )}
      {children}
    </Component>
  );
}

export default SpotlightCard;
