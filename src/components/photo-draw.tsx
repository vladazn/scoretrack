"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { UndoIcon } from "@/components/icons";
import { cx } from "@/components/ui";

export type DrawHandle = {
  /** Flattens the picture and everything drawn on it into one JPEG. */
  toBlob: () => Promise<Blob>;
};

const COLORS = [
  "#1F2430",
  "#FF6B6B",
  "#FF9F45",
  "#FFD93D",
  "#36D399",
  "#4CC9F0",
  "#8B7BF7",
  "#FF8FCF",
  "#FFFFFF",
];
const STAMPS = ["❤️", "⭐", "🔥", "😂", "🍻", "👑", "💀", "✅", "❓"];

/**
 * Brush width, as a percentage of the picture's width. The old fixed widths of
 * 6/14/28 worked out as `width / 400` of the canvas — 1.5%, 3.5% and 7% — so
 * the default below is the middle one of those, unchanged.
 */
const BRUSH_MIN_PCT = 0.5;
const BRUSH_MAX_PCT = 15;
const BRUSH_DEFAULT_PCT = 3.5;
const BRUSH_STEP_PCT = 0.5;

/**
 * Sticker size, also as a percentage of the picture's width, so one covers the
 * same share of the photo whatever resolution the source happened to be. The
 * default is the single size stickers used to have.
 */
const STAMP_MIN_PCT = 4;
const STAMP_MAX_PCT = 50;
const STAMP_DEFAULT_PCT = 13;
const STAMP_STEP_PCT = 0.5;

/** Sticker rotation in degrees, a half-turn either way from upright. */
const STAMP_MIN_ROT = -180;
const STAMP_MAX_ROT = 180;
const STAMP_DEFAULT_ROT = 0;
const STAMP_STEP_ROT = 5;

/** The canvas never exceeds this, so phones do not choke on huge bitmaps. */
const MAX_CANVAS = 1200;

type Point = { x: number; y: number };
type Mark =
  | { kind: "stroke"; color: string; width: number; points: Point[] }
  | { kind: "stamp"; emoji: string; x: number; y: number; size: number; rotation: number };

/** The translucent hint drawn mid-photo while a slider is in use. */
type Ghost =
  | { kind: "stamp"; emoji: string; size: number; rotation: number }
  | { kind: "brush"; color: string; width: number };

/**
 * A square drawing surface laid over a photo.
 *
 * All marks are kept in the picture's own pixel space and replayed on every
 * repaint, which is what makes undo free and keeps the export identical to
 * what is on screen. The canvas is sized in CSS to fit the dialog, so it can
 * never spill out of its frame the way a naturally-sized one would.
 *
 * Brush width, sticker size and sticker rotation are all held between marks:
 * set one once and every mark after it matches, until you move the slider
 * again. Nothing is ever resized after the fact — a placed mark keeps the
 * numbers it was placed with, which is what keeps undo honest.
 */
export const DrawSurface = forwardRef<DrawHandle, { src: string }>(function DrawSurface(
  { src },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const marksRef = useRef<Mark[]>([]);
  const drawingRef = useRef(false);
  /**
   * Lives in a ref, not state, so `repaint` keeps a stable identity — if it did
   * not, the image-loading effect below would re-run on every slider tick and
   * wipe every mark already placed.
   */
  const ghostRef = useRef<Ghost | null>(null);

  const [tool, setTool] = useState<"brush" | "stamp">("brush");
  const [color, setColor] = useState(COLORS[1]);
  const [brushPct, setBrushPct] = useState(BRUSH_DEFAULT_PCT);
  const [stamp, setStamp] = useState(STAMPS[0]);
  const [stampPct, setStampPct] = useState(STAMP_DEFAULT_PCT);
  const [stampRot, setStampRot] = useState(STAMP_DEFAULT_ROT);
  const [markCount, setMarkCount] = useState(0);
  const [ready, setReady] = useState(false);

  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    const image = imageRef.current;
    if (!canvas || !image) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const mark of marksRef.current) {
      if (mark.kind === "stroke") {
        ctx.strokeStyle = mark.color;
        ctx.lineWidth = mark.width;
        ctx.beginPath();
        mark.points.forEach((point, i) => {
          if (i === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        // A tap with no travel should still leave a dot.
        if (mark.points.length === 1) ctx.lineTo(mark.points[0].x + 0.01, mark.points[0].y);
        ctx.stroke();
      } else {
        // Rotating about a translated origin spins the sticker around its own
        // middle, because the text is centred on both axes.
        ctx.save();
        ctx.translate(mark.x, mark.y);
        if (mark.rotation) ctx.rotate((mark.rotation * Math.PI) / 180);
        ctx.font = `${mark.size}px serif`;
        ctx.fillText(mark.emoji, 0, 0);
        ctx.restore();
      }
    }

    // Shown only while a slider is in use, so the size and angle can be judged
    // against the actual photo before committing a tap.
    const ghost = ghostRef.current;
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      if (ghost.kind === "stamp") {
        ctx.rotate((ghost.rotation * Math.PI) / 180);
        ctx.font = `${ghost.size}px serif`;
        ctx.fillText(ghost.emoji, 0, 0);
      } else {
        ctx.fillStyle = ghost.color;
        ctx.beginPath();
        ctx.arc(0, 0, ghost.width / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const edge = Math.min(MAX_CANVAS, image.naturalWidth || MAX_CANVAS);
      canvas.width = edge;
      canvas.height = Math.round(edge * (image.naturalHeight / image.naturalWidth));
      imageRef.current = image;
      marksRef.current = [];
      setMarkCount(0);
      setReady(true);
      repaint();
    };
    image.src = src;
    return () => {
      imageRef.current = null;
      setReady(false);
    };
  }, [src, repaint]);

  /** Screen pixels to picture pixels. */
  function toCanvas(event: React.PointerEvent): Point | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onPointerDown(event: React.PointerEvent) {
    const point = toCanvas(event);
    if (!point) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    const canvas = canvasRef.current!;

    if (tool === "stamp") {
      marksRef.current.push({
        kind: "stamp",
        emoji: stamp,
        x: point.x,
        y: point.y,
        size: Math.round((canvas.width * stampPct) / 100),
        rotation: stampRot,
      });
      setMarkCount(marksRef.current.length);
      repaint();
      return;
    }

    drawingRef.current = true;
    // Brush width is a fraction of the picture, so it looks the same whatever
    // the source resolution was.
    marksRef.current.push({
      kind: "stroke",
      color,
      width: (canvas.width * brushPct) / 100,
      points: [point],
    });
    setMarkCount(marksRef.current.length);
    repaint();
  }

  function onPointerMove(event: React.PointerEvent) {
    if (!drawingRef.current) return;
    const point = toCanvas(event);
    if (!point) return;
    const current = marksRef.current[marksRef.current.length - 1];
    if (current?.kind !== "stroke") return;
    current.points.push(point);
    repaint();
  }

  function endStroke(event: React.PointerEvent) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  function clearGhost() {
    if (!ghostRef.current) return;
    ghostRef.current = null;
    repaint();
  }

  function showStampGhost(pct: number, rotation: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    ghostRef.current = {
      kind: "stamp",
      emoji: stamp,
      size: Math.round((canvas.width * pct) / 100),
      rotation,
    };
    repaint();
  }

  function showBrushGhost(pct: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    ghostRef.current = { kind: "brush", color, width: (canvas.width * pct) / 100 };
    repaint();
  }

  function undo() {
    marksRef.current.pop();
    setMarkCount(marksRef.current.length);
    repaint();
  }

  function clearAll() {
    marksRef.current = [];
    setMarkCount(0);
    repaint();
  }

  useImperativeHandle(
    ref,
    () => ({
      toBlob: () =>
        new Promise<Blob>((resolve, reject) => {
          const canvas = canvasRef.current;
          if (!canvas) return reject(new Error("Nothing to save."));
          // The slider hint is guidance, never part of the picture.
          if (ghostRef.current) {
            ghostRef.current = null;
            repaint();
          }
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("Could not save that picture."))),
            "image/jpeg",
            0.92,
          );
        }),
    }),
    [repaint],
  );

  return (
    <div className="space-y-2">
      <div className="grid place-items-center rounded-2xl bg-ink/90 p-2">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          onPointerLeave={endStroke}
          className="block max-h-[46vh] w-auto max-w-full touch-none rounded-lg"
          style={{ cursor: tool === "brush" ? "crosshair" : "pointer" }}
        />
      </div>

      <div className="space-y-2 rounded-2xl bg-white/95 p-2 ring-1 ring-ink/10">
        <div className="flex items-center gap-1.5">
          <ToolButton
            active={tool === "brush"}
            onClick={() => {
              setTool("brush");
              clearGhost();
            }}
            label="Draw"
          >
            <span
              aria-hidden
              className="h-4 w-4 rounded-full"
              style={{ background: color, outline: "2px solid rgba(31,36,48,0.15)" }}
            />
          </ToolButton>
          <ToolButton
            active={tool === "stamp"}
            onClick={() => {
              setTool("stamp");
              clearGhost();
            }}
            label="Stickers"
          >
            <span aria-hidden className="text-lg leading-none">
              {stamp}
            </span>
          </ToolButton>

          <span className="mx-1 h-6 w-px bg-ink/10" />

          <button
            type="button"
            onClick={undo}
            disabled={!markCount || !ready}
            aria-label="Undo last mark"
            className="press grid h-9 w-9 place-items-center rounded-xl hover:bg-ink/5 disabled:opacity-30"
          >
            <UndoIcon size={18} />
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={!markCount || !ready}
            className="press rounded-xl px-2.5 py-2 text-sm font-semibold text-ink/60 hover:bg-ink/5 disabled:opacity-30"
          >
            Clear
          </button>

          <span className="flex-1" />
          <span className="pr-1 text-xs text-ink/40">Optional</span>
        </div>

        {tool === "brush" ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Use colour ${swatch}`}
                  aria-pressed={color === swatch}
                  className={cx(
                    "press h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-white",
                    color === swatch ? "ring-ink" : "ring-ink/10",
                  )}
                  style={{ background: swatch }}
                />
              ))}
            </div>

            <SliderRow
              id="brush-width"
              label="Width"
              min={BRUSH_MIN_PCT}
              max={BRUSH_MAX_PCT}
              step={BRUSH_STEP_PCT}
              value={brushPct}
              valueText={`${brushPct}% of the picture wide`}
              onChange={(next) => {
                setBrushPct(next);
                showBrushGhost(next);
              }}
              onRelease={clearGhost}
              readout={`${brushPct}%`}
              preview={
                <span
                  className="rounded-full"
                  style={{
                    width: Math.min(32, 3 + brushPct * 2),
                    height: Math.min(32, 3 + brushPct * 2),
                    background: color,
                    outline: "1px solid rgba(31,36,48,0.15)",
                  }}
                />
              }
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {STAMPS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStamp(option)}
                  aria-label={`Use ${option}`}
                  aria-pressed={stamp === option}
                  className={cx(
                    "press grid h-9 w-9 place-items-center rounded-xl text-lg",
                    stamp === option ? "bg-ink/10" : "hover:bg-ink/5",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>

            <SliderRow
              id="sticker-size"
              label="Size"
              min={STAMP_MIN_PCT}
              max={STAMP_MAX_PCT}
              step={STAMP_STEP_PCT}
              value={stampPct}
              valueText={`${stampPct}% of the picture`}
              onChange={(next) => {
                setStampPct(next);
                showStampGhost(next, stampRot);
              }}
              onRelease={clearGhost}
              readout={`${stampPct}%`}
              preview={
                <span style={{ fontSize: Math.round(10 + stampPct * 0.5) }}>{stamp}</span>
              }
            />

            <SliderRow
              id="sticker-angle"
              label="Turn"
              min={STAMP_MIN_ROT}
              max={STAMP_MAX_ROT}
              step={STAMP_STEP_ROT}
              value={stampRot}
              valueText={`${stampRot} degrees`}
              onChange={(next) => {
                setStampRot(next);
                showStampGhost(stampPct, next);
              }}
              onRelease={clearGhost}
              readout={`${stampRot}°`}
              preview={
                <span
                  className="inline-block text-lg"
                  style={{ transform: `rotate(${stampRot}deg)` }}
                >
                  {stamp}
                </span>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * One labelled slider with a live preview of what it is setting and a numeric
 * readout. `onRelease` hides the on-canvas hint once the control is let go,
 * including on blur so keyboard users are not left with a stuck preview.
 */
function SliderRow({
  id,
  label,
  min,
  max,
  step,
  value,
  valueText,
  onChange,
  onRelease,
  readout,
  preview,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  valueText: string;
  onChange: (next: number) => void;
  onRelease: () => void;
  readout: string;
  preview: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="w-10 shrink-0 pl-0.5 text-xs text-ink/40">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
        onBlur={onRelease}
        className="h-9 min-w-0 flex-1 accent-ink"
      />
      <span
        aria-hidden
        className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden leading-none"
      >
        {preview}
      </span>
      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-ink/40">{readout}</span>
    </div>
  );
}

function ToolButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={cx(
        "press grid h-9 w-9 place-items-center rounded-xl",
        active ? "bg-ink/10 ring-2 ring-ink/25" : "hover:bg-ink/5",
      )}
    >
      {children}
      <span className="sr-only">{label}</span>
    </button>
  );
}
