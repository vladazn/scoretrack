"use client";

import { useEffect, useRef, useState } from "react";
import { withIdentity } from "@/lib/client";
import { cx } from "@/components/ui";
import type { PhotoDto } from "@/lib/types";

// How each polaroid in the fan is nudged and rotated. Deliberately irregular,
// so the stack looks dealt out by hand rather than laid out by a computer.
const FAN = [
  { rotate: -7, x: -4, y: 3 },
  { rotate: 5, x: 2, y: -2 },
  { rotate: -3, x: -1, y: 4 },
  { rotate: 9, x: 4, y: 0 },
];

/** Each polaroid sits this fraction of a tile to the right of the last. */
const STEP = 0.52;

export function PhotoStack({
  photos,
  compact = false,
  onOpen,
}: {
  photos: PhotoDto[];
  compact?: boolean;
  onOpen: (index: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);

  // The fan is laid out in absolute pixels, so it cannot reflow on its own.
  // Watching the card's width lets the tiles shrink instead of running off
  // the edge on a narrow column or a phone.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  if (!photos.length) return null;

  const shown = photos.slice(0, FAN.length);
  const extra = photos.length - shown.length;

  const preferred = compact ? 68 : 96;
  // The polaroid's own side padding, plus the widest sideways nudge in the fan.
  const chrome = (compact ? 8 : 13) + 8;
  const span = 1 + (shown.length - 1) * STEP;
  const tile = available
    ? Math.max(36, Math.min(preferred, Math.floor((available - chrome) / span)))
    : preferred;

  // Room for the polaroid's own bottom lip plus the rotation overhang.
  const height = tile + Math.round(tile * (compact ? 0.35 : 0.33));

  return (
    <div ref={hostRef} className="photo-stack relative mt-2" style={{ height }}>
      {shown.map((photo, index) => {
        const fan = FAN[index];
        const isTop = index === shown.length - 1;
        return (
          <button
            key={photo.id}
            type="button"
            onClick={() => onOpen(index)}
            aria-label={
              isTop && photos.length > 1
                ? `Open ${photos.length} photos`
                : (photo.caption ?? "Open photo")
            }
            className={cx(
              "polaroid absolute top-0 origin-bottom press",
              compact && "polaroid-sm",
            )}
            style={{
              zIndex: index + 1,
              left: Math.round(index * tile * STEP + fan.x),
              rotate: `${fan.rotate}deg`,
              translate: `0 ${fan.y}px`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withIdentity(photo.thumbUrl)}
              alt={photo.caption ?? ""}
              className="block bg-ink/5 object-cover"
              style={{ width: tile, height: tile }}
              loading="lazy"
              draggable={false}
            />
            {isTop && extra > 0 ? (
              <span className="absolute -right-1.5 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-ink px-1 text-xs font-bold text-cream ring-2 ring-white">
                +{extra}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
