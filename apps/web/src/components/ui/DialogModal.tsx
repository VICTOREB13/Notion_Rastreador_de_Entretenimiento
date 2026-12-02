"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DialogModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  ariaLabel?: string;
  hideHeader?: boolean;
  children?: React.ReactNode;
  maxWidth?: string;
  preventBackdropClose?: boolean;
  className?: string;
  contentClassName?: string;
}

function isOutsideDialog(
  e: React.PointerEvent<HTMLDialogElement>,
  dialog: HTMLDialogElement
): boolean {
  const r = dialog.getBoundingClientRect();
  return (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  );
}

export function DialogModal({
  isOpen,
  onClose,
  title,
  subtitle,
  ariaLabel,
  hideHeader = false,
  children,
  maxWidth = "max-w-2xl",
  preventBackdropClose = false,
  className,
  contentClassName,
}: DialogModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const lenis = (window as unknown as { __lenis?: { stop: () => void; start: () => void } }).__lenis;

    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      }
      lenis?.stop();
    } else if (dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      lenis?.start();
    }

    return () => {
      if (isOpen) {
        lenis?.start();
      }
    };
  }, [isOpen]);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    if (isOpen) {
      onClose?.();
    }
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (preventBackdropClose) {
      e.preventDefault();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || preventBackdropClose || "closedBy" in HTMLDialogElement.prototype) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isOutsideDialog(e, dialog);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (
      !dialog ||
      preventBackdropClose ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      pressedOutsideRef.current = false;
      return;
    }
    const wasOutside = pressedOutsideRef.current;
    pressedOutsideRef.current = false;
    if (wasOutside && isOutsideDialog(e, dialog)) {
      dialog.close();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      data-lenis-prevent
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={subtitle ? subtitleId : undefined}
      aria-label={!title ? ariaLabel : undefined}
      onClose={handleDialogClose}
      onCancel={handleCancel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...({ closedby: preventBackdropClose ? "none" : "any" } as Record<string, unknown>)}
      className={cn(
        "modal-dialog open:flex open:flex-col w-[calc(100%-2rem)] max-h-[88vh] p-0 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden",
        maxWidth,
        className
      )}
    >
      {isOpen && (
        <>
          {!hideHeader && (
            <div className="bg-zinc-50/80 dark:bg-zinc-950/70 border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 py-4 sm:py-5 flex items-start justify-between gap-4 shrink-0">
              <div>
                {title && (
                  <h1
                    id={titleId}
                    className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100"
                  >
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p id={subtitleId} className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="p-2 rounded-xl text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-100 dark:hover:bg-rose-500/10 hover:rotate-90 active:scale-90 transition-all duration-200 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}

          <div
            data-lenis-prevent
            className={cn(
              "p-4 sm:p-6 overflow-y-auto flex-1 space-y-6 custom-scrollbar text-zinc-800 dark:text-zinc-200",
              contentClassName
            )}
          >
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}

export default DialogModal;
