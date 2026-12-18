"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { Modal } from "@/components/modal";
import { TopBar } from "@/components/top-bar";
import { Avatar, Banner, Button, Field, Spinner, inputClass, cx } from "@/components/ui";
import { api } from "@/lib/client";
import { BOARD_THEMES, type BoardSummaryDto, type PendingInviteDto } from "@/lib/types";

export default function BoardsPage() {
  const { me, ready } = useIdentity();
  const router = useRouter();
  const [boards, setBoards] = useState<BoardSummaryDto[] | null>(null);
  const [invites, setInvites] = useState<PendingInviteDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const [boardData, inviteData] = await Promise.all([
        api<{ boards: BoardSummaryDto[] }>("/api/boards"),
        api<{ invites: PendingInviteDto[] }>("/api/invites/pending"),
      ]);
      setBoards(boardData.boards);
      setInvites(inviteData.invites);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your boards.");
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!me) {
      router.replace("/signin?next=/boards");
      return;
    }
    void load();
  }, [ready, me, router, load]);

  if (!ready || !me) {
    return (
      <main className="grid min-h-dvh place-items-center bg-cream">
        <Spinner label="Finding you…" />
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-cream">
      <TopBar title="Your boards" />

      <div className="mx-auto w-full max-w-3xl px-3 pb-24 pt-2 sm:px-4">
        {error ? <Banner>{error}</Banner> : null}

        {invites.length ? (
          <section className="mb-6">
            <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wide text-ink/50">
              Waiting for you
            </h2>
            <ul className="space-y-2">
              {invites.map((invite) => (
                <InviteRow key={invite.id} invite={invite} onDone={load} />
              ))}
            </ul>
          </section>
        ) : null}

        {boards === null ? (
          <div className="grid place-items-center py-16">
            <Spinner label="Loading boards…" />
          </div>
        ) : boards.length === 0 ? (
          <EmptyState onCreate={() => setCreating(true)} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {boards.map((board) => (
              <li key={board.id}>
                <BoardCard board={board} />
              </li>
            ))}
          </ul>
        )}

        {boards?.length ? (
          <div className="mt-5">
            <Button size="lg" className="w-full sm:w-auto" onClick={() => setCreating(true)}>
              ➕ New board
            </Button>
          </div>
        ) : null}
      </div>

      {creating ? (
        <CreateBoard
          onClose={() => setCreating(false)}
          onCreated={(slug) => router.push(`/b/${slug}`)}
        />
      ) : null}
    </main>
  );
}

function BoardCard({ board }: { board: BoardSummaryDto }) {
  const leader = board.members.reduce<number>((best, m) => Math.max(best, m.score), 0);
  const themeClass =
    { cork: "board-cork", paper: "board-paper", night: "board-night", candy: "board-candy" }[
      board.theme
    ] ?? "board-cork";

  return (
    <Link
      href={`/b/${board.slug}`}
      className="press block overflow-hidden rounded-2xl ring-2 ring-ink/10 transition-shadow hover:shadow-[var(--shadow-card)]"
    >
      <div className={cx("px-4 pb-3 pt-3", themeClass)}>
        <h3
          className="truncate font-title text-xl"
          style={{ color: "var(--board-fg)" }}
        >
          {board.name}
        </h3>
        {board.tagline ? (
          <p className="truncate font-hand text-lg" style={{ color: "var(--board-fg-soft)" }}>
            {board.tagline}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-3 bg-white px-4 py-3">
        {board.members.length ? (
          <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            {board.members.map((member) => (
              <li key={member.username} className="flex items-center gap-1.5">
                <Avatar
                  emoji={member.avatarEmoji}
                  color={member.avatarColor}
                  src={member.avatarUrl}
                  size={24}
                  ring={false}
                />
                <span
                  className={cx(
                    "font-display text-xl font-bold tabular-nums",
                    member.score === leader && leader > 0 ? "text-ink" : "text-ink/40",
                  )}
                >
                  {member.score}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <span className="shrink-0 text-xs font-semibold text-ink/40">
          {board.entryCount} {board.entryCount === 1 ? "entry" : "entries"}
        </span>
      </div>
    </Link>
  );
}

function InviteRow({ invite, onDone }: { invite: PendingInviteDto; onDone: () => Promise<void> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function respond(accept: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (accept) {
        const data = await api<{ boardSlug: string }>(`/api/invites/${invite.token}`, {
          method: "POST",
        });
        router.push(`/b/${data.boardSlug}`);
        return;
      }
      await api(`/api/invites/${invite.token}`, { method: "DELETE" });
      await onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That did not work.");
      setBusy(false);
    }
  }

  return (
    <li className="rounded-2xl bg-white p-3 ring-2 ring-sunshine/60">
      <div className="flex items-center gap-3">
        <Avatar
          emoji={invite.invitedByEmoji}
          color={invite.invitedByColor}
          src={invite.invitedByAvatarUrl}
          size={40}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-bold text-ink">{invite.boardName}</p>
          <p className="truncate text-sm text-ink/55">@{invite.invitedBy} invited you</p>
        </div>
      </div>
      {error ? <p className="mt-2 text-sm font-semibold text-coral">{error}</p> : null}
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => respond(true)} disabled={busy} className="flex-1">
          Join
        </Button>
        <Button size="sm" variant="ghost" onClick={() => respond(false)} disabled={busy}>
          No thanks
        </Button>
      </div>
    </li>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="rounded-3xl bg-white px-6 py-12 text-center ring-2 ring-ink/10">
      <p className="text-5xl">🗂️</p>
      <h2 className="mt-3 font-title text-2xl text-ink">No boards yet</h2>
      <p className="mx-auto mt-1 max-w-xs font-hand text-xl text-ink/55">
        Start one, invite the other party, and begin the record-keeping.
      </p>
      <Button size="lg" className="mt-5" onClick={onCreate}>
        ➕ Make your first board
      </Button>
    </div>
  );
}

function CreateBoard({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (slug: string) => void;
}) {
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [theme, setTheme] = useState("cork");
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ board: { slug: string } }>("/api/boards", {
        method: "POST",
        body: {
          name: name.trim(),
          tagline: tagline.trim() || undefined,
          theme,
          invite: invite.trim() || undefined,
        },
      });
      onCreated(data.board.slug);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create that board.");
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New board"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={create} disabled={busy || !name.trim()}>
            {busy ? "Creating…" : "Create board"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {error ? <Banner>{error}</Banner> : null}

        <Field label="What are we keeping score of?">
          <input
            data-autofocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Movie Night Reckoning"
            maxLength={80}
            className={inputClass}
          />
        </Field>

        <Field label="Tagline (optional)">
          <input
            value={tagline}
            onChange={(event) => setTagline(event.target.value)}
            placeholder="She picks, we drink."
            maxLength={160}
            className={inputClass}
          />
        </Field>

        <div>
          <p className="mb-1.5 font-display text-sm font-semibold text-ink/70">Board style</p>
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
                  onClick={() => setTheme(option.id)}
                  aria-pressed={theme === option.id}
                  title={option.label}
                  className={cx(
                    "press h-14 rounded-xl ring-2 ring-offset-2 ring-offset-cream",
                    themeClass,
                    theme === option.id ? "ring-ink" : "ring-transparent",
                  )}
                >
                  <span className="sr-only">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Field
          label="Invite someone (optional)"
          hint="Their @username, or an email address if they have not signed up yet."
        >
          <input
            value={invite}
            onChange={(event) => setInvite(event.target.value)}
            placeholder="@spicy_walrus"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={inputClass}
          />
        </Field>
      </div>
    </Modal>
  );
}
