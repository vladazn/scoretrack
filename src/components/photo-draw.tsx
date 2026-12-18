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
const WIDTHS = [6, 14, 28];
const STAMPS = ["❤️", "⭐", "🔥", "😂", "🍻", "👑", "💀", "✅", "❓"];

/** The canvas never exceeds this, so phones do not choke on huge bitmaps. */
const MAX_CANVAS = 1200;

type Point = { x: number; y: number };
type Mark =
  | { kind: "stroke"; color: string; width: number; points: Point[] }
  | { kind: "stamp"; emoji: string; x: number; y: number; size: number };

/**
 * A square drawing surface laid over a photo.
 *
 * All marks are kept in the picture's own pixel space and replayed on every
 * repaint, which is what makes undo free and keeps the export identical to
 * what is on screen. The canvas is sized in CSS to fit the dialog, so it can
 * never spill out of its frame the way a naturally-sized one would.
 */
export const DrawSurface = forwardRef<DrawHandle, { src: string }>(function DrawSurface(
  { src },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const marksRef = useRef<Mark[]>([]);
  const drawingRef = useRef(false);

  const [tool, setTool] = useState<"brush" | "stamp">("brush");
  const [color, setColor] = useState(COLORS[1]);
  const [width, setWidth] = useState(WIDTHS[1]);
  const [stamp, setStamp] = useState(STAMPS[0]);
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
        ctx.font = `${mark.size}px serif`;
        ctx.fillText(mark.emoji, mark.x, mark.y);
      }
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

    if (tool === "stamp") {
      const canvas = canvasRef.current!;
      marksRef.current.push({
        kind: "stamp",
        emoji: stamp,
        x: point.x,
        y: point.y,
        size: Math.round(canvas.width * 0.13),
      });
      setMarkCount(marksRef.current.length);
      repaint();
      return;
    }

    drawingRef.current = true;
    const canvas = canvasRef.current!;
    // Brush width is a fraction of the picture, so it looks the same whatever
    // the source resolution was.
    marksRef.current.push({
      kind: "stroke",
      color,
      width: (width / 400) * canvas.width,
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
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("Could not save that picture."))),
            "image/jpeg",
            0.92,
          );
        }),
    }),
    [],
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
          <ToolButton active={tool === "brush"} onClick={() => setTool("brush")} label="Draw">
            <span
              aria-hidden
              className="h-4 w-4 rounded-full"
              style={{ background: color, outline: "2px solid rgba(31,36,48,0.15)" }}
            />
          </ToolButton>
          <ToolButton active={tool === "stamp"} onClick={() => setTool("stamp")} label="Stickers">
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
            <span className="mx-1 h-6 w-px bg-ink/10" />
            {WIDTHS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setWidth(option)}
                aria-label={`Brush size ${option}`}
                aria-pressed={width === option}
                className={cx(
                  "press grid h-8 w-8 place-items-center rounded-full",
                  width === option ? "bg-ink/10" : "hover:bg-ink/5",
                )}
              >
                <span
                  aria-hidden
                  className="rounded-full bg-ink"
                  style={{ width: option / 2.2, height: option / 2.2 }}
                />
              </button>
            ))}
          </div>
        ) : (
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
        )}
      </div>
    </div>
  );
});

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
