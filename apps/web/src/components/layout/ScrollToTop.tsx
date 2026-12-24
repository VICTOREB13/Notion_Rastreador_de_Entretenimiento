"use client";

import { useState, useEffect, useRef } from "react";
import { ArrowUp } from "lucide-react";
import { clsx } from "clsx";

export function ScrollToTop() {
  const [isVisible, setIsVisible] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsVisible(!entry.isIntersecting);
        }
      },
      { threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible && buttonRef.current && document.activeElement === buttonRef.current) {
      const main = document.querySelector("main");
      if (main instanceof HTMLElement) {
        if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
        main.focus({ preventScroll: true });
      } else {
        buttonRef.current.blur();
      }
    }
  }, [isVisible]);

  const scrollToTop = () => {
    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <>
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 h-[300px] w-px opacity-0"
      />
      <button
        ref={buttonRef}
        type="button"
        onClick={scrollToTop}
        tabIndex={isVisible ? 0 : -1}
        aria-hidden={!isVisible}
        className={clsx(
          "fixed bottom-8 right-4 sm:right-8 z-30 min-w-[44px] min-h-[44px] p-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-floating active:scale-[0.97] transition-[opacity,transform,background-color] duration-200 ease-(--ease-out) cursor-pointer border border-rose-400/30 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950",
          isVisible
            ? "opacity-100 translate-y-0 visible"
            : "opacity-0 translate-y-6 pointer-events-none invisible"
        )}
        aria-label="Volver arriba"
        title="Volver arriba"
      >
        <ArrowUp className="w-5 h-5" aria-hidden="true" />
      </button>
    </>
  );
}

export default ScrollToTop;
