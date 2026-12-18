"use client";

import { useEffect, useRef } from "react";
import { cx } from "@/components/ui";

/**
 * A bottom sheet on phones, a centred card on wider screens. Closes on Escape
 * and on backdrop click; keeps focus inside while open.
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  size = "md",
  bare = false,
}: {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "full";
  bare?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const widths = {
    sm: "sm:max-w-sm",
    md: "sm:max-w-lg",
    lg: "sm:max-w-3xl",
    full: "sm:max-w-[min(96vw,1200px)]",
  }[size];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-ink/55 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        className={cx(
          "relative flex max-h-[92dvh] w-full flex-col",
          widths,
          bare
            ? ""
            : "rounded-t-3xl bg-cream shadow-[var(--shadow-lift)] sm:rounded-3xl",
        )}
      >
        {title && !bare ? (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-ink/10 px-4 py-3">
            <h2 className="font-title text-xl text-ink">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="press grid h-8 w-8 place-items-center rounded-full text-ink/50 hover:bg-ink/5 hover:text-ink"
            >
              ✕
            </button>
          </div>
        ) : null}

        <div className={cx("min-h-0 flex-1 overflow-y-auto", bare ? "" : "px-4 py-4")}>
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 border-t border-ink/10 px-4 py-3">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
