"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/modal";
import { PhotoPrepModal } from "@/components/photo-prep";
import { StickerPickerModal } from "@/components/sticker-picker";
import { CameraIcon, CloseIcon } from "@/components/icons";
import { Avatar, Banner, Button, Field, Sticker, cx, inputClass } from "@/components/ui";
import { api } from "@/lib/client";
import { MAX_PHOTOS_PER_ENTRY } from "@/lib/constants";
import { fromDateInputValue, toDateInputValue } from "@/lib/dates";
import { findSticker } from "@/lib/stickers";
import type { EntryDto, MemberDto } from "@/lib/types";

export function EntryComposer({
  boardSlug,
  members,
  columnUserId: initialColumn,
  entry,
  onClose,
  onSaved,
}: {
  boardSlug: string;
  /** Every column on the board — any of them can be written to. */
  members: MemberDto[];
  /** Which column to start on; the card can be moved before saving. */
  columnUserId: string;
  /** Present when editing an existing entry. */
  entry?: EntryDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = Boolean(entry);

  const [columnUserId, setColumnUserId] = useState(
    entry?.authorId ?? initialColumn ?? members[0]?.userId,
  );
  const column = members.find((member) => member.userId === columnUserId) ?? members[0];

  const [sticker, setSticker] = useState<string | null>(entry?.sticker ?? null);
  const [title, setTitle] = useState(entry?.title ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [points, setPoints] = useState(entry?.points ?? 1);
  const [happenedAt, setHappenedAt] = useState(
    toDateInputValue(entry?.happenedAt ?? new Date().toISOString()),
  );
  // Photos are cropped to the polaroid square before they ever leave the
  // browser, so what you framed is exactly what gets stored.
  const [shots, setShots] = useState<{ blob: Blob; url: string }[]>([]);
  const [toCrop, setToCrop] = useState<File[] | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stickerInfo = findSticker(sticker);
  const canSave = Boolean(sticker || title.trim() || note.trim());

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const payload = {
        columnUserId,
        sticker,
        title: title.trim() || null,
        note: note.trim() || null,
        points,
        happenedAt: fromDateInputValue(happenedAt),
      };

      if (editing && entry) {
        await api(`/api/entries/${entry.id}`, { method: "PATCH", body: payload });
      } else {
        setProgress(shots.length ? "Saving entry…" : null);
        const created = await api<{ entry: EntryDto }>(`/api/boards/${boardSlug}/entries`, {
          method: "POST",
          body: payload,
        });

        if (shots.length) {
          setProgress(`Uploading ${shots.length} photo${shots.length === 1 ? "" : "s"}…`);
          const form = new FormData();
          shots.forEach((shot, i) => form.append("photos", shot.blob, `photo-${i + 1}.jpg`));
          await api(`/api/entries/${created.entry.id}/photos`, { method: "POST", body: form });
        }
      }

      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that.");
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <>
      <Modal
        title={editing ? "Edit entry" : "New entry"}
        onClose={onClose}
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <div className="flex items-center gap-2">
              {progress ? <span className="text-sm text-ink/55">{progress}</span> : null}
              <Button onClick={save} disabled={busy || !canSave}>
                {busy
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : `Add to ${column?.columnLabel ?? "the board"}`}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {error ? <Banner>{error}</Banner> : null}

          {members.length > 1 ? (
            <div>
              <p className="mb-1.5 font-display text-sm font-semibold text-ink/70">
                {editing ? "Sits in" : "Goes in"}
              </p>
              <div className="flex gap-2">
                {members.map((member) => {
                  const selected = member.userId === columnUserId;
                  return (
                    <button
                      key={member.userId}
                      type="button"
                      onClick={() => setColumnUserId(member.userId)}
                      aria-pressed={selected}
                      className={cx(
                        "press flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 py-2 text-left ring-2 transition",
                        selected ? "bg-white" : "bg-white/50 ring-ink/10 hover:ring-ink/25",
                      )}
                      style={selected ? { boxShadow: `inset 0 0 0 2px ${member.accent}` } : undefined}
                    >
                      <Avatar
                        emoji={member.avatarEmoji}
                        color={member.avatarColor}
                        src={member.avatarUrl}
                        size={28}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-sm font-bold text-ink">
                          {member.columnLabel}
                        </span>
                        <span className="block truncate text-xs text-ink/50">
                          {member.isMe ? "you" : `@${member.username}`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="press grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-white ring-2 ring-ink/10 hover:ring-ink/30"
              aria-label={stickerInfo ? `Sticker: ${stickerInfo.name}. Change it.` : "Pick a sticker"}
            >
              {sticker ? (
                <Sticker slug={sticker} size={60} />
              ) : (
                <span className="text-center text-xs font-semibold leading-tight text-ink/45">
                  Pick a<br />sticker
                </span>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-ink">
                {stickerInfo ? stickerInfo.name : "No sticker yet"}
              </p>
              <p className="mt-0.5 text-sm text-ink/50">
                {stickerInfo
                  ? "Tap it to swap for another."
                  : "61 to choose from — drinks, films, books, flights and more."}
              </p>
            </div>
          </div>

          <Field label="Title">
            <input
              data-autofocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="She picked Love Actually. Again."
              maxLength={120}
              className={inputClass}
            />
          </Field>

          <Field label="Notes">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What happened, and who owes whom."
              rows={3}
              maxLength={2000}
              className={cx(inputClass, "resize-y")}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="When">
              <input
                type="date"
                value={happenedAt}
                onChange={(event) => setHappenedAt(event.target.value)}
                className={inputClass}
              />
            </Field>

            <Field label="Worth" hint="Points on the tally.">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPoints((p) => Math.max(0, p - 1))}
                  aria-label="Fewer points"
                  className="press grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-lg font-bold ring-2 ring-ink/12"
                >
                  −
                </button>
                <span className="grid h-10 flex-1 place-items-center rounded-xl bg-white font-display text-lg font-bold tabular-nums ring-2 ring-ink/12">
                  {points}
                </span>
                <button
                  type="button"
                  onClick={() => setPoints((p) => Math.min(99, p + 1))}
                  aria-label="More points"
                  className="press grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-lg font-bold ring-2 ring-ink/12"
                >
                  +
                </button>
              </div>
            </Field>
          </div>

          {!editing ? (
            <div>
              <p className="mb-1.5 font-display text-sm font-semibold text-ink/70">Photos</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(event) => {
                  const picked = Array.from(event.target.files ?? []).slice(
                    0,
                    MAX_PHOTOS_PER_ENTRY - shots.length,
                  );
                  if (picked.length) setToCrop(picked);
                  event.target.value = "";
                }}
              />

              {shots.length ? (
                <ul className="mb-2 flex flex-wrap gap-2">
                  {shots.map((shot, index) => (
                    <li key={shot.url} className="polaroid polaroid-sm relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={shot.url} alt="" className="block h-16 w-16 object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setShots((current) => {
                            URL.revokeObjectURL(shot.url);
                            return current.filter((_, i) => i !== index);
                          })
                        }
                        aria-label={`Remove photo ${index + 1}`}
                        className="press absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ink text-cream"
                      >
                        <CloseIcon size={12} weight={2.4} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {shots.length < MAX_PHOTOS_PER_ENTRY ? (
                <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
                  <CameraIcon size={17} />
                  Add photos
                </Button>
              ) : (
                <p className="text-sm text-ink/50">That is the {MAX_PHOTOS_PER_ENTRY}-photo limit.</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink/50">
              Photos are added from the card itself, with the camera button.
            </p>
          )}
        </div>
      </Modal>

      {toCrop ? (
        <PhotoPrepModal
          files={toCrop}
          onCancel={() => setToCrop(null)}
          onDone={(blobs) => {
            setToCrop(null);
            setShots((current) =>
              [
                ...current,
                ...blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) })),
              ].slice(0, MAX_PHOTOS_PER_ENTRY),
            );
          }}
        />
      ) : null}

      {pickerOpen ? (
        <StickerPickerModal
          value={sticker}
          onPick={setSticker}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
    </>
  );
}
