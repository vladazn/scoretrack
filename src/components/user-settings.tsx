"use client";

import { useEffect, useRef, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { Modal } from "@/components/modal";
import { Avatar, Banner, Button, Field, inputClass, cx } from "@/components/ui";
import { PhotoPrepModal } from "@/components/photo-prep";
import { AVATAR_EDGE } from "@/lib/avatar-size";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-rules";
import { CameraIcon } from "@/components/icons";
import { api } from "@/lib/client";
import { ACCENT_PALETTE, AVATAR_EMOJI } from "@/lib/palette";
import type { MeDto } from "@/lib/types";

const PALETTE = ACCENT_PALETTE;
const EMOJI_CHOICES = AVATAR_EMOJI;

export function UserSettings({ onClose }: { onClose: () => void }) {
  const { me, setMe, refresh } = useIdentity();
  const [username, setUsername] = useState(me?.username ?? "");
  const [emoji, setEmoji] = useState(me?.avatarEmoji ?? "🙂");
  const [color, setColor] = useState(me?.avatarColor ?? PALETTE[0]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [availability, setAvailability] = useState<{ available: boolean; reason: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toCrop, setToCrop] = useState<File[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function uploadAvatar(file: Blob) {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("avatar", file, "avatar.jpg");
      const data = await api<{ me: MeDto }>("/api/me/avatar", { method: "POST", body: form });
      setMe(data.me);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload that picture.");
    } finally {
      setUploading(false);
    }
  }

  async function removeAvatar() {
    setUploading(true);
    setError(null);
    try {
      const data = await api<{ me: MeDto }>("/api/me/avatar", { method: "DELETE" });
      setMe(data.me);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove that picture.");
    } finally {
      setUploading(false);
    }
  }

  // Live availability check, debounced so typing does not hammer the API.
  useEffect(() => {
    const trimmed = username.trim().toLowerCase();
    if (!trimmed || trimmed === me?.username) {
      setAvailability(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await api<{
          availability: { available: boolean; reason: string | null } | null;
          suggestions: string[];
        }>(`/api/me/username?check=${encodeURIComponent(trimmed)}`);
        setAvailability(data.availability);
        setSuggestions(data.suggestions);
      } catch {
        setAvailability(null);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [username, me?.username]);

  async function reroll() {
    const data = await api<{ suggestions: string[] }>("/api/me/username");
    setSuggestions(data.suggestions);
    if (data.suggestions[0]) setUsername(data.suggestions[0]);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { avatarEmoji: emoji, avatarColor: color };
      if (username.trim().toLowerCase() !== me?.username) payload.username = username.trim();
      const data = await api<{ me: MeDto }>("/api/me", { method: "PATCH", body: payload });
      setMe(data.me);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that.");
    } finally {
      setSaving(false);
    }
  }

  if (!me) return null;

  const changed =
    username.trim().toLowerCase() !== me.username ||
    emoji !== me.avatarEmoji ||
    color !== me.avatarColor;

  return (
    <>
    <Modal
      title="Your profile"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving || !changed || availability?.available === false}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="rounded-2xl bg-white p-3 ring-1 ring-ink/10">
          <div className="flex items-center gap-3">
            <Avatar emoji={emoji} color={color} src={me.avatarUrl} size={64} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-bold text-ink">
                @{username.trim().toLowerCase() || "…"}
              </p>
              <p className="truncate text-sm text-ink/50">{me.email}</p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) setToCrop([file]);
              event.target.value = "";
            }}
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? (
                "Uploading…"
              ) : (
                <>
                  <CameraIcon size={17} />
                  {me.avatarUrl ? "Replace photo" : "Upload a photo"}
                </>
              )}
            </Button>
            {me.avatarUrl ? (
              <Button size="sm" variant="ghost" onClick={removeAvatar} disabled={uploading}>
                Remove photo
              </Button>
            ) : null}
          </div>

          <p className="mt-2 text-xs leading-relaxed text-ink/45">
            Cropped to a {AVATAR_EDGE}px square on upload — that small version is the only one
            kept, and the full-size original is discarded along with its location data.
          </p>
        </div>

        {error ? <Banner>{error}</Banner> : null}

        <PasswordSection me={me} onChanged={refresh} />

        <Field
          label="Username"
          hint="Letters, numbers, underscores and periods. This is what people type to invite you."
          error={availability?.reason ?? (availability?.available === false ? "That one is taken." : null)}
        >
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-display font-bold text-ink/40">
                @
              </span>
              <input
                data-autofocus
                value={username}
                onChange={(event) => setUsername(event.target.value.toLowerCase())}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={24}
                className={cx(inputClass, "pl-7")}
              />
            </div>
            <Button variant="secondary" onClick={reroll} aria-label="Suggest another username">
              🎲
            </Button>
          </div>
        </Field>

        {availability?.available ? (
          <p className="-mt-3 text-sm font-semibold text-moss">@{username.trim().toLowerCase()} is free.</p>
        ) : null}

        {suggestions.length ? (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setUsername(name)}
                className="press rounded-full bg-white px-2.5 py-1 text-sm font-semibold text-ink/70 ring-1 ring-ink/10 hover:text-ink"
              >
                @{name}
              </button>
            ))}
          </div>
        ) : null}

        <div>
          <p className="mb-1.5 font-display text-sm font-semibold text-ink/70">
            {me.avatarUrl ? "Emoji avatar (used if you remove the photo)" : "Emoji avatar"}
          </p>
          <div className="grid grid-cols-10 gap-1 rounded-2xl bg-white p-2 ring-1 ring-ink/10">
            {EMOJI_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => setEmoji(choice)}
                aria-label={`Use ${choice}`}
                aria-pressed={emoji === choice}
                className={cx(
                  "press grid aspect-square place-items-center rounded-lg text-lg",
                  emoji === choice ? "bg-ink/10 ring-2 ring-ink/30" : "hover:bg-ink/5",
                )}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-display text-sm font-semibold text-ink/70">Colour</p>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`Use colour ${swatch}`}
                aria-pressed={color === swatch}
                className={cx(
                  "press h-9 w-9 rounded-full ring-2 ring-offset-2 ring-offset-cream",
                  color === swatch ? "ring-ink" : "ring-transparent",
                )}
                style={{ background: swatch }}
              />
            ))}
          </div>
        </div>
      </div>
    </Modal>

    {toCrop ? (
      <PhotoPrepModal
        files={toCrop}
        round
        allowDraw={false}
        onCancel={() => setToCrop(null)}
        onDone={(blobs) => {
          setToCrop(null);
          if (blobs[0]) void uploadAvatar(blobs[0]);
        }}
      />
    ) : null}
    </>
  );
}

/**
 * Adding a password is optional: Google and magic links already get you in.
 * It exists so you are not locked out if you lose access to the inbox, and so
 * signing in works without waiting for an email.
 */
function PasswordSection({ me, onChanged }: { me: MeDto; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function reset() {
    setOpen(false);
    setCurrent("");
    setNext("");
    setError(null);
  }

  async function run(action: "save" | "remove") {
    setBusy(true);
    setError(null);
    try {
      if (action === "save") {
        await api("/api/me/password", {
          method: "PUT",
          body: me.hasPassword ? { currentPassword: current, password: next } : { password: next },
        });
        setDone("Password saved.");
      } else {
        await api("/api/me/password", {
          method: "DELETE",
          body: { currentPassword: current },
        });
        setDone("Password removed.");
      }
      reset();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white/60 p-3 ring-1 ring-ink/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display font-bold text-ink">Password</p>
          <p className="text-sm text-ink/55">
            {me.hasPassword ? "Set — you can sign in without email." : "Not set."}
            {me.hasGoogle ? " Google is connected." : ""}
          </p>
        </div>
        {!open ? (
          <div className="flex gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => { setOpen(true); setDone(null); }}>
              {me.hasPassword ? "Change" : "Add a password"}
            </Button>
          </div>
        ) : null}
      </div>

      {done ? <p className="mt-2 text-sm font-semibold text-moss">{done}</p> : null}

      {open ? (
        <div className="mt-3 space-y-3">
          {error ? <Banner>{error}</Banner> : null}

          {me.hasPassword ? (
            <Field label="Current password">
              <input
                type="password"
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                autoComplete="current-password"
                className={inputClass}
              />
            </Field>
          ) : null}

          <Field label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
            <input
              type="password"
              value={next}
              onChange={(event) => setNext(event.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </Field>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => run("save")}
              disabled={busy || next.length < MIN_PASSWORD_LENGTH || (me.hasPassword && !current)}
            >
              {busy ? "Saving…" : "Save password"}
            </Button>
            <Button size="sm" variant="ghost" onClick={reset} disabled={busy}>
              Cancel
            </Button>
            {me.hasPassword ? (
              <>
                <span className="flex-1" />
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => run("remove")}
                  disabled={busy || !current}
                >
                  Remove
                </Button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
