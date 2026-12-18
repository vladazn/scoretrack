"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { TopBar } from "@/components/top-bar";
import { Avatar, Banner, Button, Field, Spinner, inputClass, cx } from "@/components/ui";
import { api } from "@/lib/client";
import { ACCENT_PALETTE } from "@/lib/palette";
import { BOARD_THEMES, type BoardDto, type InviteDto } from "@/lib/types";

export default function BoardSettingsPage() {
  const params = useParams<{ slug: string }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const router = useRouter();
  const { me, ready } = useIdentity();

  const [board, setBoard] = useState<BoardDto | null>(null);
  const [invites, setInvites] = useState<InviteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [boardData, inviteData] = await Promise.all([
        api<{ board: BoardDto }>(`/api/boards/${slug}`),
        api<{ invites: InviteDto[] }>(`/api/boards/${slug}/invites`),
      ]);
      setBoard(boardData.board);
      setInvites(inviteData.invites);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load that board.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (!ready) return;
    if (!me) {
      router.replace(`/signin?next=/b/${slug}/settings`);
      return;
    }
    void load();
  }, [ready, me, slug, router, load]);

  if (loading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-cream">
        <Spinner label="Loading settings…" />
      </main>
    );
  }

  if (!board) {
    return (
      <main className="min-h-dvh bg-cream">
        <TopBar backHref="/boards" title="Settings" />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <p className="text-5xl">🤷</p>
          <h1 className="mt-3 font-display text-xl font-bold text-ink">
            {error ?? "That board is not here."}
          </h1>
        </div>
      </main>
    );
  }

  const isOwner = board.myRole === "owner";

  return (
    <main className="min-h-dvh bg-cream pb-20">
      <TopBar backHref={`/b/${board.slug}`} title="Board settings" />

      <div className="mx-auto w-full max-w-2xl space-y-6 px-3 pt-3 sm:px-4">
        {error ? <Banner>{error}</Banner> : null}

        <People board={board} invites={invites} onChanged={load} />

        <InviteSection boardSlug={board.slug} invites={invites} onChanged={load} />

        {isOwner ? <BoardDetails board={board} onChanged={load} /> : null}

        <DangerZone board={board} onDone={() => router.push("/boards")} />
      </div>
    </main>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-white p-4 ring-2 ring-ink/10">
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
      {description ? <p className="mt-0.5 text-sm text-ink/55">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function People({
  board,
  invites,
  onChanged,
}: {
  board: BoardDto;
  invites: InviteDto[];
  onChanged: () => Promise<void>;
}) {
  const pending = invites.filter((invite) => invite.status === "pending");

  return (
    <Section title="Columns" description="Rename a column or change its colour.">
      <ul className="space-y-2">
        {board.members.map((member) => (
          <MemberRow key={member.id} board={board} member={member} onChanged={onChanged} />
        ))}
      </ul>

      {pending.length ? (
        <ul className="mt-3 space-y-2 border-t border-ink/10 pt-3">
          {pending.map((invite) => (
            <li
              key={invite.id}
              className="flex flex-wrap items-center gap-2 rounded-xl bg-sunshine/15 px-3 py-2"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-sunshine/40 text-sm">
                ⏳
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-sm font-bold text-ink">
                  {invite.addressedTo}
                </span>
                <span className="block text-xs text-ink/50">
                  invited by @{invite.invitedBy} · not accepted yet
                </span>
              </span>
              <CopyButton value={invite.url} />
              <button
                type="button"
                onClick={async () => {
                  await api(`/api/boards/${board.slug}/invites/${invite.id}`, { method: "DELETE" });
                  await onChanged();
                }}
                className="press rounded-full px-2 py-1 text-xs font-bold text-coral hover:bg-coral/10"
              >
                Withdraw
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}

function MemberRow({
  board,
  member,
  onChanged,
}: {
  board: BoardDto;
  member: BoardDto["members"][number];
  onChanged: () => Promise<void>;
}) {
  const [label, setLabel] = useState(member.columnLabel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const canEdit = member.isMe || board.myRole === "owner";

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/boards/${board.slug}/members/${member.id}`, { method: "PATCH", body });
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl bg-cream/70 p-2.5">
      <div className="flex items-center gap-2">
        <Avatar
          emoji={member.avatarEmoji}
          color={member.avatarColor}
          src={member.avatarUrl}
          size={36}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-bold text-ink">@{member.username}</p>
          <p className="text-xs text-ink/50">
            {member.role === "owner" ? "owner" : "member"}
            {member.isMe ? " · you" : ""} · {member.score} point
            {member.score === 1 ? "" : "s"}
          </p>
        </div>
        {canEdit && !(member.role === "owner" && board.members.length > 1) ? (
          confirmRemove ? (
            <span className="flex items-center gap-1">
              <Button
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api(`/api/boards/${board.slug}/members/${member.id}`, {
                      method: "DELETE",
                    });
                    await onChanged();
                  } catch (cause) {
                    setError(cause instanceof Error ? cause.message : "Could not remove them.");
                    setBusy(false);
                  }
                }}
              >
                {member.isMe ? "Leave" : "Remove"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>
                Cancel
              </Button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              className="press rounded-full px-2 py-1 text-xs font-bold text-coral hover:bg-coral/10"
            >
              {member.isMe ? "Leave board" : "Remove"}
            </button>
          )
        ) : null}
      </div>

      {confirmRemove ? (
        <p className="mt-1.5 rounded-lg bg-coral/10 px-2 py-1.5 text-xs font-semibold text-[#8c2f2f]">
          This deletes {member.isMe ? "your" : "their"} {member.entryCount} entr
          {member.entryCount === 1 ? "y" : "ies"} on this board, photos and all.
        </p>
      ) : null}

      {canEdit ? (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="min-w-[10rem] flex-1">
            <Field label="Column name">
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                onBlur={() => {
                  if (label.trim() && label !== member.columnLabel) {
                    void patch({ columnLabel: label.trim() });
                  }
                }}
                maxLength={40}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-1 pb-1">
            {ACCENT_PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                disabled={busy}
                onClick={() => patch({ accent: swatch })}
                aria-label={`Column colour ${swatch}`}
                aria-pressed={member.accent === swatch}
                className={cx(
                  "press h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-cream",
                  member.accent === swatch ? "ring-ink" : "ring-transparent",
                )}
                style={{ background: swatch }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="mt-1 text-sm font-semibold text-coral">{error}</p> : null}
    </li>
  );
}

function InviteSection({
  boardSlug,
  invites,
  onChanged,
}: {
  boardSlug: string;
  invites: InviteDto[];
  onChanged: () => Promise<void>;
}) {
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUrl, setLastUrl] = useState<string | null>(null);

  async function invite() {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ invite: InviteDto }>(`/api/boards/${boardSlug}/invites`, {
        method: "POST",
        body: { target: target.trim() },
      });
      setLastUrl(data.invite.url);
      setTarget("");
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send that invite.");
    } finally {
      setBusy(false);
    }
  }

  const accepted = invites.filter((invite) => invite.status === "accepted");

  return (
    <Section
      title="Invite someone"
      description="Their @username if they are already here, or an email address if they are not."
    >
      <div className="space-y-3">
        {error ? <Banner>{error}</Banner> : null}

        <div className="flex gap-2">
          <input
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="@spicy_walrus or them@example.com"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={inputClass}
            onKeyDown={(event) => {
              if (event.key === "Enter" && target.trim()) void invite();
            }}
          />
          <Button onClick={invite} disabled={busy || !target.trim()}>
            {busy ? "…" : "Invite"}
          </Button>
        </div>

        {lastUrl ? (
          <div className="rounded-xl bg-mint/15 p-3 ring-1 ring-mint/40">
            <p className="text-sm font-semibold text-[#0a5c47]">
              Invite created. Send them this link — or they will see it waiting on their boards page.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2 py-1.5 text-xs text-ink/70">
                {lastUrl}
              </code>
              <CopyButton value={lastUrl} />
            </div>
          </div>
        ) : null}

        {accepted.length ? (
          <p className="text-xs text-ink/45">
            {accepted.length} invite{accepted.length === 1 ? "" : "s"} already accepted.
          </p>
        ) : null}
      </div>
    </Section>
  );
}

function BoardDetails({ board, onChanged }: { board: BoardDto; onChanged: () => Promise<void> }) {
  const [name, setName] = useState(board.name);
  const [tagline, setTagline] = useState(board.tagline ?? "");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await api(`/api/boards/${board.slug}`, { method: "PATCH", body });
      await onChanged();
      setSaved(true);
      setTimeout(() => setSaved(false), 1600);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="The board itself">
      <div className="space-y-3">
        <Field label="Name">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => name.trim() && name !== board.name && patch({ name: name.trim() })}
            maxLength={80}
            className={inputClass}
          />
        </Field>

        <Field label="Tagline">
          <input
            value={tagline}
            onChange={(event) => setTagline(event.target.value)}
            onBlur={() => tagline !== (board.tagline ?? "") && patch({ tagline: tagline.trim() || null })}
            maxLength={160}
            className={inputClass}
          />
        </Field>

        <div>
          <p className="mb-1.5 font-display text-sm font-semibold text-ink/70">Style</p>
          <div className="grid grid-cols-4 gap-2">
            {BOARD_THEMES.map((option) => {
              const themeClass =
                { cork: "board-cork", paper: "board-paper", night: "board-night", candy: "board-candy" }[
                  option.id
                ] ?? "board-cork";
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={busy}
                  onClick={() => patch({ theme: option.id })}
                  aria-pressed={board.theme === option.id}
                  title={option.label}
                  className={cx(
                    "press h-14 rounded-xl ring-2 ring-offset-2 ring-offset-white",
                    themeClass,
                    board.theme === option.id ? "ring-ink" : "ring-transparent",
                  )}
                >
                  <span className="sr-only">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {saved ? <p className="text-sm font-semibold text-moss">Saved.</p> : null}
      </div>
    </Section>
  );
}

function DangerZone({ board, onDone }: { board: BoardDto; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (board.myRole !== "owner") return null;

  return (
    <section className="rounded-2xl bg-coral/10 p-4 ring-2 ring-coral/30">
      <h2 className="font-display text-lg font-bold text-[#8c2f2f]">Delete this board</h2>
      <p className="mt-0.5 text-sm text-[#8c2f2f]/80">
        Every entry, photo and tally mark goes with it. There is no undo.
      </p>
      {error ? <p className="mt-2 text-sm font-semibold text-coral">{error}</p> : null}
      <div className="mt-3">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#8c2f2f]">
              Really delete “{board.name}”?
            </span>
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api(`/api/boards/${board.slug}`, { method: "DELETE" });
                  onDone();
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : "Could not delete it.");
                  setBusy(false);
                }
              }}
            >
              Yes, delete it
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
            Delete board
          </Button>
        )}
      </div>
    </section>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          window.prompt("Copy this link:", value);
        }
      }}
      className="press shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-ink/70 ring-1 ring-ink/15"
    >
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}
