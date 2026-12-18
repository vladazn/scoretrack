"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import { DrawSurface, type DrawHandle } from "@/components/photo-draw";
import { Banner, Button } from "@/components/ui";

/**
 * A real Polaroid's image window is square, so that is the shape every photo
 * on a board gets. The ratio is fixed — you choose which part of the picture
 * it frames, not what shape it is, which is what keeps a column of cards
 * looking like a set rather than a pile of odd rectangles.
 */
export const POLAROID_ASPECT = 1;

/** Smallest on-screen crop box, in CSS pixels. */
const MIN_BOX = 56;
/** The server caps uploads at 2000px; no point handing it more than this. */
const MAX_OUTPUT_EDGE = 1600;

type Box = { x: number; y: number; w: number };
type Handle = "nw" | "ne" | "sw" | "se";
type DragMode = "move" | Handle;
type Frame = { w: number; h: number };

/** Keeps a box inside the picture, the right shape, and big enough to see. */
function fit(box: Box, frame: Frame, aspect: number): Box {
  const maxW = Math.min(frame.w, frame.h * aspect);
  const w = Math.max(Math.min(MIN_BOX, maxW), Math.min(box.w, maxW));
  const h = w / aspect;
  return {
    w,
    x: Math.min(Math.max(0, box.x), Math.max(0, frame.w - w)),
    y: Math.min(Math.max(0, box.y), Math.max(0, frame.h - h)),
  };
}

function centred(frame: Frame, aspect: number): Box {
  const w = Math.min(frame.w, frame.h * aspect);
  return { x: (frame.w - w) / 2, y: (frame.h - w / aspect) / 2, w };
}

/**
 * Walks each picked file through crop, then optionally drawing, before it is
 * uploaded. Everything happens in the browser: what leaves the device is the
 * finished square, so there is no original to go back and edit afterwards and
 * no second copy sitting in storage.
 */
export function PhotoPrepModal({
  files,
  aspect = POLAROID_ASPECT,
  round = false,
  allowDraw = true,
  onDone,
  onCancel,
}: {
  files: File[];
  aspect?: number;
  /** Shows the crop as a circle — for avatars, which are always round. */
  round?: boolean;
  /** Avatars skip the drawing step. */
  allowDraw?: boolean;
  onDone: (blobs: Blob[]) => void;
  onCancel: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<"crop" | "draw">("crop");
  const [finished, setFinished] = useState<Blob[]>([]);
  const [frame, setFrame] = useState<Frame>({ w: 0, h: 0 });
  const [box, setBox] = useState<Box | null>(null);
  const [drawSrc, setDrawSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const imgRef = useRef<HTMLImageElement>(null);
  const drawRef = useRef<DrawHandle>(null);
  const drag = useRef<{ mode: DragMode; px: number; py: number; from: Box } | null>(null);

  const file = files[index];
  const [src, setSrc] = useState<string | null>(null);

  // One object URL per source file, released as soon as we move off it.
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    setBox(null);
    setError(null);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // The cropped copy only exists while the drawing step is open.
  useEffect(() => {
    if (!drawSrc) return;
    return () => URL.revokeObjectURL(drawSrc);
  }, [drawSrc]);

  const measure = useCallback(() => {
    const img = imgRef.current;
    if (!img || !img.clientWidth) return;
    const next = { w: img.clientWidth, h: img.clientHeight };
    setFrame(next);
    setBox((current) => (current ? fit(current, next, aspect) : centred(next, aspect)));
  }, [aspect]);

  // The picture is sized by the viewport, so the box has to follow it.
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  function startDrag(event: React.PointerEvent, mode: DragMode) {
    if (!box) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { mode, px: event.clientX, py: event.clientY, from: box };
  }

  function onDrag(event: React.PointerEvent) {
    const state = drag.current;
    if (!state) return;
    event.preventDefault();

    const dx = event.clientX - state.px;
    const dy = event.clientY - state.py;
    const { from, mode } = state;
    const fromH = from.w / aspect;

    if (mode === "move") {
      setBox(fit({ ...from, x: from.x + dx, y: from.y + dy }, frame, aspect));
      return;
    }

    // Resizing keeps the opposite corner pinned. Width leads and height
    // follows it, so the ratio can never drift.
    const grow = mode === "se" || mode === "ne" ? dx : -dx;
    const w = from.w + grow;
    const h = w / aspect;
    const x = mode === "nw" || mode === "sw" ? from.x + (from.w - w) : from.x;
    const y = mode === "nw" || mode === "ne" ? from.y + (fromH - h) : from.y;

    setBox(fit({ x, y, w }, frame, aspect));
  }

  function endDrag(event: React.PointerEvent) {
    if (!drag.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    drag.current = null;
  }

  async function cropCurrent(): Promise<Blob> {
    const img = imgRef.current;
    if (!img || !box || !frame.w) throw new Error("That picture has not finished loading.");

    // The picture is drawn scaled down to fit the screen; map the box back up
    // to the real pixels so nothing is thrown away needlessly.
    const scale = img.naturalWidth / frame.w;
    const sw = box.w * scale;
    const sh = (box.w / aspect) * scale;

    const outW = Math.max(1, Math.min(MAX_OUTPUT_EDGE, Math.round(sw)));
    const outH = Math.max(1, Math.round(outW / aspect));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser will not let us crop images.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, box.x * scale, box.y * scale, sw, sh, 0, 0, outW, outH);

    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Could not save that crop."))),
        "image/jpeg",
        0.92,
      ),
    );
  }

  /** Banks the finished picture and moves to the next file, or finishes. */
  function advance(blob: Blob) {
    const all = [...finished, blob];
    if (index + 1 < files.length) {
      setFinished(all);
      setIndex(index + 1);
      setStage("crop");
      setDrawSrc(null);
    } else {
      onDone(all);
    }
  }

  async function next() {
    setBusy(true);
    setError(null);
    try {
      if (stage === "crop") {
        const cropped = await cropCurrent();
        if (allowDraw) {
          setDrawSrc(URL.createObjectURL(cropped));
          setStage("draw");
        } else {
          advance(cropped);
        }
      } else {
        const handle = drawRef.current;
        if (!handle) throw new Error("The drawing surface is not ready yet.");
        advance(await handle.toBlob());
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not process that one.");
    } finally {
      setBusy(false);
    }
  }

  const last = index + 1 >= files.length;
  const boxH = box ? box.w / aspect : 0;
  const counter = files.length > 1 ? ` — ${index + 1} of ${files.length}` : "";

  return (
    <Modal
      title={
        (stage === "crop" ? (round ? "Crop your picture" : "Crop to a polaroid") : "Draw on it") +
        counter
      }
      onClose={onCancel}
      footer={
        <div className="flex items-center justify-between gap-2">
          {stage === "draw" ? (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setStage("crop");
                setDrawSrc(null);
              }}
            >
              Back to crop
            </Button>
          ) : (
            <Button variant="ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          )}

          <Button onClick={next} disabled={busy || (stage === "crop" && !box)}>
            {busy
              ? "Working…"
              : stage === "crop"
                ? allowDraw
                  ? "Next"
                  : "Use this crop"
                : last
                  ? "Add photo"
                  : "Next photo"}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error ? <Banner>{error}</Banner> : null}

        {stage === "crop" ? (
          <>
            <p className="text-sm text-ink/55">
              Drag the frame to choose what is in shot, or pull a corner to zoom it.
              {round ? " Avatars are cropped square and shown as a circle." : ""}
            </p>

            <div className="grid place-items-center rounded-2xl bg-ink/90 p-2">
              <div className="relative inline-block leading-none">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={imgRef}
                    src={src}
                    alt=""
                    onLoad={measure}
                    onError={() => setError("That file could not be opened as an image.")}
                    className="block max-h-[52vh] max-w-full select-none"
                    draggable={false}
                  />
                ) : null}

                {box ? (
                  <div
                    role="group"
                    aria-label="Crop frame"
                    onPointerDown={(event) => startDrag(event, "move")}
                    onPointerMove={onDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className={[
                      "absolute cursor-move touch-none border-2 border-white",
                      round ? "rounded-full" : "rounded-sm",
                    ].join(" ")}
                    style={{
                      left: box.x,
                      top: box.y,
                      width: box.w,
                      height: boxH,
                      // Everything outside the frame dims, in one declaration.
                      boxShadow: "0 0 0 9999px rgba(16, 18, 26, 0.6)",
                    }}
                  >
                    {(["nw", "ne", "sw", "se"] as Handle[]).map((handle) => (
                      <span
                        key={handle}
                        onPointerDown={(event) => startDrag(event, handle)}
                        onPointerMove={onDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        className="absolute h-6 w-6 touch-none rounded-full border-2 border-white bg-ink/70"
                        style={{
                          left: handle[1] === "w" ? -12 : undefined,
                          right: handle[1] === "e" ? -12 : undefined,
                          top: handle[0] === "n" ? -12 : undefined,
                          bottom: handle[0] === "s" ? -12 : undefined,
                          cursor:
                            handle === "nw" || handle === "se" ? "nwse-resize" : "nesw-resize",
                        }}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        ) : drawSrc ? (
          <>
            <p className="text-sm text-ink/55">
              Scribble on it, or just press {last ? "Add photo" : "Next photo"} to leave it alone.
            </p>
            <DrawSurface ref={drawRef} src={drawSrc} />
          </>
        ) : null}
      </div>
    </Modal>
  );
}
