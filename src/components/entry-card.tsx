"use client";

import { useState } from "react";
import { PhotoPrepModal } from "@/components/photo-prep";
import { PhotoStack } from "@/components/photo-stack";
import { PhotoViewer } from "@/components/photo-viewer";
import { CameraIcon, PencilIcon, SmileyIcon, TrashIcon } from "@/components/icons";
import { Button, Sticker, cx } from "@/components/ui";
import { api } from "@/lib/client";
import { friendlyDate } from "@/lib/dates";
import { MAX_PHOTOS_PER_ENTRY } from "@/lib/constants";
import { REACTION_EMOJI, type EntryDto } from "@/lib/types";

export function EntryCard({
  entry,
  accent,
  compact,
  onChanged,
  onEdit,
}: {
  entry: EntryDto;
  accent: string;
  compact: boolean;
  onChanged: () => void;
  onEdit: (entry: EntryDto) => void;
}) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [addingPhotos, setAddingPhotos] = useState(false);
  const [toCrop, setToCrop] = useState<File[] | null>(null);

  async function toggleReaction(emoji: string) {
    setReactionsOpen(false);
    try {
      await api(`/api/entries/${entry.id}/reactions`, { method: "POST", body: { emoji } });
      onChanged();
    } catch {
      /* a failed reaction is not worth an alert */
    }
  }

  async function uploadPhotos(blobs: Blob[]) {
    setAddingPhotos(true);
    try {
      const form = new FormData();
      blobs.forEach((blob, i) => form.append("photos", blob, `photo-${i + 1}.jpg`));
      await api(`/api/entries/${entry.id}/photos`, { method: "POST", body: form });
      onChanged();
    } catch (cause) {
      window.alert(cause instanceof Error ? cause.message : "Could not add those photos.");
    } finally {
      setAddingPhotos(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/entries/${entry.id}`, { method: "DELETE" });
      onChanged();
    } catch (cause) {
      window.alert(cause instanceof Error ? cause.message : "Could not delete that.");
      setBusy(false);
    }
  }

  const stickerSize = compact ? 40 : 54;

  return (
    <>
      <article
        className={cx(
          "index-card pop-in relative rounded-xl shadow-[var(--shadow-card)]",
          compact ? "px-2.5 pb-2.5 pt-5" : "px-3.5 pb-3 pt-6",
        )}
        style={{
          rotate: `${entry.tilt}deg`,
          borderTop: `3px solid ${accent}`,
        }}
      >
        <span aria-hidden className={`tape tape-${entry.tape}`} />

        {entry.sticker ? (
          <Sticker
            slug={entry.sticker}
            size={stickerSize}
            className="absolute -right-2 -top-3 rotate-6 drop-shadow-sm"
          />
        ) : null}

        <header className={cx("pr-8", entry.sticker && compact && "pr-9")}>
          {entry.title ? (
            <h3
              className={cx(
                "font-hand leading-tight text-ink",
                compact ? "text-xl" : "text-2xl",
              )}
            >
              {entry.title}
            </h3>
          ) : null}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink/40">
            <span>{friendlyDate(entry.happenedAt)}</span>
            {entry.points !== 1 ? (
              <span className="rounded-full bg-ink/10 px-1.5 py-0.5 text-ink/60">
                +{entry.points}
              </span>
            ) : null}
            {entry.createdByUsername ? (
              <span className="normal-case tracking-normal text-ink/35">
                logged by @{entry.createdByUsername}
              </span>
            ) : null}
          </p>
        </header>

        {entry.note ? (
          <p
            className={cx(
              "mt-1.5 whitespace-pre-wrap break-words text-ink/80",
              compact ? "text-[13px] leading-5" : "text-[15px] leading-6",
            )}
          >
            {entry.note}
          </p>
        ) : null}

        {entry.photos.length ? (
          <PhotoStack photos={entry.photos} compact={compact} onOpen={setViewerIndex} />
        ) : null}

        <footer className="mt-2 flex flex-wrap items-center gap-1">
          {entry.reactions.map((reaction) => (
            <button
              key={reaction.emoji}
              type="button"
              onClick={() => toggleReaction(reaction.emoji)}
              className={cx(
                "press rounded-full px-1.5 py-0.5 text-xs font-bold ring-1",
                reaction.mine
                  ? "bg-blurple/15 text-blurple ring-blurple/40"
                  : "bg-white text-ink/60 ring-ink/10",
              )}
            >
              {reaction.emoji} {reaction.count}
            </button>
          ))}

          <div className="relative">
            <button
              type="button"
              onClick={() => setReactionsOpen((open) => !open)}
              aria-label="React to this"
              aria-expanded={reactionsOpen}
              className="press grid h-6 w-6 place-items-center rounded-full text-ink/45 hover:bg-ink/5 hover:text-ink/75"
            >
              <SmileyIcon size={16} />
            </button>
            {reactionsOpen ? (
              <div className="absolute bottom-full left-0 z-20 mb-1 flex gap-0.5 rounded-full bg-white p-1 shadow-[var(--shadow-lift)] ring-1 ring-ink/10">
                {REACTION_EMOJI.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => toggleReaction(emoji)}
                    aria-label={`React ${emoji}`}
                    className="press grid h-7 w-7 place-items-center rounded-full text-base hover:bg-ink/5"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <span className="flex-1" />

          {entry.canEdit ? (
            <>
              {entry.photos.length < MAX_PHOTOS_PER_ENTRY ? (
                <label
                  className="press grid h-6 w-6 cursor-pointer place-items-center rounded-full text-ink/45 hover:bg-ink/5 hover:text-ink/75"
                  title="Add photos"
                >
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    disabled={addingPhotos}
                    onChange={(event) => {
                      const picked = Array.from(event.target.files ?? []).slice(
                        0,
                        MAX_PHOTOS_PER_ENTRY - entry.photos.length,
                      );
                      if (picked.length) setToCrop(picked);
                      event.target.value = "";
                    }}
                  />
                  {addingPhotos ? (
                    <span
                      aria-hidden
                      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink/20 border-t-ink/60"
                    />
                  ) : (
                    <CameraIcon size={16} />
                  )}
                  <span className="sr-only">Add photos</span>
                </label>
              ) : null}

              <button
                type="button"
                onClick={() => onEdit(entry)}
                aria-label="Edit this entry"
                className="press grid h-6 w-6 place-items-center rounded-full text-ink/45 hover:bg-ink/5 hover:text-ink/75"
              >
                <PencilIcon size={16} />
              </button>

              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete this entry"
                className="press grid h-6 w-6 place-items-center rounded-full text-ink/45 hover:bg-coral/10 hover:text-coral"
              >
                <TrashIcon size={16} />
              </button>
            </>
          ) : null}
        </footer>

        {confirmDelete ? (
          <div className="absolute inset-0 z-20 grid place-items-center rounded-xl bg-cream/95 p-3 text-center">
            <div>
              <p className="font-display text-sm font-bold text-ink">Delete this entry?</p>
              {entry.photos.length ? (
                <p className="mt-0.5 text-xs text-ink/55">
                  Its {entry.photos.length} photo{entry.photos.length === 1 ? "" : "s"} go too.
                </p>
              ) : null}
              <div className="mt-2 flex justify-center gap-1.5">
                <Button size="sm" variant="danger" onClick={remove} disabled={busy}>
                  Delete
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </article>

      {toCrop ? (
        <PhotoPrepModal
          files={toCrop}
          onCancel={() => setToCrop(null)}
          onDone={(blobs) => {
            setToCrop(null);
            void uploadPhotos(blobs);
          }}
        />
      ) : null}

      {viewerIndex !== null ? (
        <PhotoViewer
          photos={entry.photos}
          startIndex={viewerIndex}
          canEdit={entry.canEdit}
          onClose={() => setViewerIndex(null)}
          onChanged={onChanged}
        />
      ) : null}
    </>
  );
}
