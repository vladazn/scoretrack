"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Banner, Button, cx, inputClass } from "@/components/ui";
import { TrashIcon } from "@/components/icons";
import { api, withIdentity } from "@/lib/client";
import type { PhotoDto } from "@/lib/types";

export function PhotoViewer({
  photos,
  startIndex,
  canEdit,
  onClose,
  onChanged,
}: {
  photos: PhotoDto[];
  startIndex: number;
  canEdit: boolean;
  onClose: () => void;
  /** Called after a caption change or delete so the board can refetch. */
  onChanged: () => void;
}) {
  const [index, setIndex] = useState(Math.min(startIndex, Math.max(photos.length - 1, 0)));
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const photo = photos[index];

  useEffect(() => {
    setCaption(photo?.caption ?? "");
    setConfirmDelete(false);
    setError(null);
  }, [photo?.id, photo?.caption]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setIndex((i) => Math.min(i + 1, photos.length - 1));
      if (event.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photos.length]);

  if (!photo) return null;

  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await run();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} size="full" bare>
      <div className="flex h-[92dvh] flex-col gap-2 p-2 sm:p-3">
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-black/40 px-2.5 py-1 text-sm font-semibold text-cream">
            {index + 1} / {photos.length}
          </span>
          <span className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="press grid h-9 w-9 place-items-center rounded-full bg-black/40 text-cream"
          >
            ✕
          </button>
        </div>

        {error ? <Banner>{error}</Banner> : null}

          {/* The picture fills this box and is letterboxed inside it by
              object-contain, so it fits whatever its size or shape. Centring
              the image and capping it with max-height instead does not work:
              the row would then be sized by the image and the percentage has
              nothing definite to resolve against, so it is ignored and a big
              photo spills over the strip below. */}
          <div className="relative min-h-0 flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={photo.id}
              src={withIdentity(photo.url)}
              alt={photo.caption ?? "Photo"}
              className="absolute inset-0 h-full w-full object-contain"
              draggable={false}
            />

            {photos.length > 1 ? (
              <>
                <NavButton
                  side="left"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(i - 1, 0))}
                />
                <NavButton
                  side="right"
                  disabled={index === photos.length - 1}
                  onClick={() => setIndex((i) => Math.min(i + 1, photos.length - 1))}
                />
              </>
            ) : null}
          </div>

          {photos.length > 1 ? (
            <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-1">
              {photos.map((item, itemIndex) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIndex(itemIndex)}
                  aria-label={`Photo ${itemIndex + 1}`}
                  aria-current={itemIndex === index}
                  className={cx(
                    "press shrink-0 overflow-hidden rounded-lg ring-2",
                    itemIndex === index ? "ring-cream" : "ring-transparent opacity-60",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={withIdentity(item.thumbUrl)}
                    alt=""
                    className="block h-14 w-14 object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          ) : null}

          <div className="shrink-0 rounded-2xl bg-white/95 p-2 ring-1 ring-ink/10">
            {canEdit ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  onBlur={() => {
                    if ((photo.caption ?? "") === caption) return;
                    void act(() =>
                      api(`/api/photos/${photo.id}`, {
                        method: "PATCH",
                        body: { caption: caption || null },
                      }),
                    );
                  }}
                  placeholder="Add a caption…"
                  maxLength={200}
                  className={cx(inputClass, "min-w-[12rem] flex-1")}
                />

                {confirmDelete ? (
                  <span className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          await api(`/api/photos/${photo.id}`, { method: "DELETE" });
                          if (photos.length === 1) onClose();
                          else setIndex((i) => Math.max(0, i - 1));
                        })
                      }
                    >
                      Delete for good
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                      Keep
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDelete(true)}
                    disabled={busy}
                    aria-label="Delete this photo"
                  >
                    <TrashIcon size={16} />
                  </Button>
                )}
              </div>
            ) : photo.caption ? (
              <p className="px-1 font-hand text-xl text-ink">{photo.caption}</p>
            ) : (
              <p className="px-1 text-sm text-ink/40">No caption.</p>
            )}
          </div>
      </div>
    </Modal>
  );
}

function NavButton({
  side,
  disabled,
  onClick,
}: {
  side: "left" | "right";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Previous photo" : "Next photo"}
      className={cx(
        "press absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-xl text-cream disabled:opacity-20",
        side === "left" ? "left-1" : "right-1",
      )}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}
