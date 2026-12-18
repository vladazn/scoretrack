"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { withIdentity } from "@/lib/client";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * An uploaded picture when there is one, otherwise an emoji on a colour.
 * Everyone starts on the emoji, so an avatar is never a blank grey circle.
 */
export function Avatar({
  emoji,
  color,
  src,
  size = 32,
  ring = true,
}: {
  emoji: string;
  color: string;
  src?: string | null;
  size?: number;
  ring?: boolean;
}) {
  const shared = cx("block shrink-0 rounded-full", ring && "ring-2 ring-white/90");

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={withIdentity(src)}
        alt=""
        aria-hidden
        width={size}
        height={size}
        className={cx(shared, "object-cover")}
        style={{ width: size, height: size, background: color }}
        draggable={false}
      />
    );
  }

  // Drawn as SVG text rather than a centred span. An emoji glyph does not sit
  // in the middle of its line box — it hangs below the baseline and the box
  // is shaped by whatever text font is in scope — so laying it out as text
  // leaves it visibly high and off to one side inside the circle. SVG centres
  // on the glyph itself, which is the same every time.
  return (
    <svg
      aria-hidden
      className={shared}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      style={{ background: color }}
    >
      <text
        x="20"
        y="20"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="22"
        fontFamily='"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
      >
        {emoji}
      </text>
    </svg>
  );
}

export function Sticker({
  slug,
  size = 44,
  className,
}: {
  slug: string;
  size?: number;
  className?: string;
}) {
  return (
    // Plain <img> rather than next/image: these are tiny static SVGs with no
    // optimisation to do, and it keeps them working offline in the demo.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/stickers/${slug}.svg`}
      alt=""
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...rest
}: ButtonProps) {
  const base =
    "press inline-flex items-center justify-center gap-2 rounded-full font-display font-semibold disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2 text-[15px]",
    lg: "px-5 py-3 text-base",
  }[size];
  const variants = {
    primary: "bg-ink text-cream shadow-[0_3px_0_rgba(31,36,48,0.35)] hover:bg-ink/90",
    secondary: "bg-white text-ink ring-2 ring-ink/15 hover:ring-ink/30",
    ghost: "text-ink/70 hover:text-ink hover:bg-ink/5",
    danger: "bg-coral text-white shadow-[0_3px_0_rgba(190,60,60,0.45)] hover:brightness-95",
  }[variant];

  return <button className={cx(base, sizes, variants, className)} {...rest} />;
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-display text-sm font-semibold text-ink/70">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-sm font-semibold text-coral">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-sm text-ink/50">{hint}</span>
      ) : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border-0 bg-white px-3 py-2.5 text-[16px] text-ink ring-2 ring-ink/12 placeholder:text-ink/35 focus:ring-blurple";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" aria-live="polite" className="inline-flex items-center gap-2 text-ink/60">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink/20 border-t-ink/70" />
      <span className="text-sm">{label}</span>
    </span>
  );
}

export function Banner({
  tone = "error",
  children,
}: {
  tone?: "error" | "info" | "success";
  children: ReactNode;
}) {
  const tones = {
    error: "bg-coral/15 text-[#8c2f2f] ring-coral/40",
    info: "bg-sky/15 text-[#0b4f66] ring-sky/40",
    success: "bg-mint/15 text-[#0a5c47] ring-mint/40",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-xl px-3 py-2 text-sm font-semibold ring-1", tones)}>
      {children}
    </div>
  );
}
