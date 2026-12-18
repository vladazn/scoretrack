"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "@/components/icons";
import { EntryComposer } from "@/components/add-entry";
import { EntryCard } from "@/components/entry-card";
import { useIdentity } from "@/components/identity-provider";
import { Scoreboard } from "@/components/scoreboard";
import { TopBar } from "@/components/top-bar";
import { Banner, Button, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/client";
import type { BoardDto, EntryDto, MemberDto } from "@/lib/types";

const THEME_CLASS: Record<string, string> = {
  cork: "board-cork",
  paper: "board-paper",
  night: "board-night",
  candy: "board-candy",
};

/** Keeps the two demo windows roughly in step without a socket. */
const POLL_MS = 7000;

export default function BoardPage() {
  const params = useParams<{ slug: string }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const router = useRouter();
  const { me, ready } = useIdentity();

  const [board, setBoard] = useState<BoardDto | null>(null);
  const [entries, setEntries] = useState<EntryDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [focus, setFocus] = useState("all");
  const [composerFor, setComposerFor] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<EntryDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const narrow = useIsNarrow();

  const load = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      if (!slug) return;
      try {
        const [boardData, entryData] = await Promise.all([
          api<{ board: BoardDto }>(`/api/boards/${slug}`),
          api<{ entries: EntryDto[]; nextCursor: string | null }>(
            `/api/boards/${slug}/entries`,
          ),
        ]);
        setBoard(boardData.board);
        setEntries(entryData.entries);
        setNextCursor(entryData.nextCursor);
        setError(null);
      } catch (cause) {
        if (!quiet) setError(cause instanceof Error ? cause.message : "Could not load that board.");
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    if (!ready) return;
    if (!me) {
      router.replace(`/signin?next=/b/${slug}`);
      return;
    }
    void load();
  }, [ready, me, slug, router, load]);

  // Light polling so a change made in the other window turns up here. Pauses
  // while the tab is hidden and while a dialog is open, to avoid yanking
  // content out from under someone mid-edit.
  const dialogOpen = composerFor !== null || editingEntry !== null;
  useEffect(() => {
    if (!me || dialogOpen) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load({ quiet: true });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [me, dialogOpen, load]);

  async function loadMore() {
    if (!nextCursor || !slug) return;
    setLoadingMore(true);
    try {
      const data = await api<{ entries: EntryDto[]; nextCursor: string | null }>(
        `/api/boards/${slug}/entries?cursor=${encodeURIComponent(nextCursor)}`,
      );
      setEntries((current) => [...current, ...data.entries]);
      setNextCursor(data.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load more.");
    } finally {
      setLoadingMore(false);
    }
  }

  const members = useMemo(
    () => (board ? [...board.members].sort((a, b) => a.position - b.position) : []),
    [board],
  );
  const visibleMembers = focus === "all" ? members : members.filter((m) => m.userId === focus);
  const compact = narrow && visibleMembers.length > 1;

  if (loading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-cream">
        <Spinner label="Opening the board…" />
      </main>
    );
  }

  if (!board) {
    return (
      <main className="min-h-dvh bg-cream">
        <TopBar backHref="/boards" title="Board" />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <p className="text-5xl">🤷</p>
          <h1 className="mt-3 font-display text-xl font-bold text-ink">
            {error ?? "That board is not here."}
          </h1>
          <Link href="/boards" className="mt-4 inline-block">
            <Button>Back to your boards</Button>
          </Link>
        </div>
      </main>
    );
  }

  const themeClass = THEME_CLASS[board.theme] ?? "board-cork";
  const onDark = board.theme === "night";

  return (
    <main className={cx("min-h-dvh pb-28", themeClass)}>
      <TopBar
        backHref="/boards"
        title={board.name}
        onDark={onDark}
        right={
          <Link
            href={`/b/${board.slug}/settings`}
            aria-label="Board settings"
            className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80 text-base ring-2 ring-ink/10"
          >
            ⚙️
          </Link>
        }
      />

      {board.tagline ? (
        <p
          className="px-3 pt-1 text-center font-hand text-xl"
          style={{ color: "var(--board-fg-soft)" }}
        >
          {board.tagline}
        </p>
      ) : null}

      {/* Columns are capped so cards stay card-shaped on a wide screen rather
          than stretching into banners. */}
      <div className="mx-auto w-full max-w-5xl">
        <Scoreboard members={members} focus={focus} onFocus={setFocus} />

        {error ? (
          <div className="px-3 pb-2">
            <Banner>{error}</Banner>
          </div>
        ) : null}

        {members.length === 1 ? (
          <div className="mx-auto mb-2 max-w-md px-3">
          <div className="rounded-2xl bg-white/90 px-4 py-3 text-center">
            <p className="font-display font-bold text-ink">It takes two to keep score.</p>
            <p className="mt-0.5 text-sm text-ink/60">
              Invite the other party from{" "}
              <Link href={`/b/${board.slug}/settings`} className="font-semibold underline">
                board settings
              </Link>
              .
            </p>
          </div>
        </div>
      ) : null}

      <div
        className={cx(
          "flex items-start gap-1.5 px-1.5 sm:gap-2 sm:px-3",
          members.length > 3 && focus === "all" && "overflow-x-auto",
        )}
      >
        {visibleMembers.map((member, index) => (
          <div
            key={member.id}
            className={cx(
              "flex min-w-0 flex-1 items-start",
              members.length > 3 && focus === "all" && "min-w-[11rem]",
            )}
          >
            {index > 0 ? (
              <span
                aria-hidden
                className="score-divider mr-1.5 w-0.5 shrink-0 self-stretch sm:mr-2"
              />
            ) : null}
            <Column
              member={member}
              entries={entries.filter((entry) => entry.authorId === member.userId)}
              compact={compact}
              onChanged={() => load({ quiet: true })}
              onEdit={setEditingEntry}
            />
          </div>
        ))}
      </div>

        {nextCursor ? (
          <div className="mt-4 flex justify-center">
            <Button variant="secondary" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Older entries"}
            </Button>
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => setComposerFor(me?.id ?? members[0]?.userId ?? null)}
        aria-label="Add entry"
        className="fab press fixed bottom-4 right-4 z-20 flex items-center gap-2 rounded-full bg-ink px-5 py-3.5 font-display text-base font-bold text-cream shadow-[0_6px_0_rgba(31,36,48,0.3),var(--shadow-lift)]"
        style={{ paddingBottom: "max(0.875rem, env(safe-area-inset-bottom))" }}
      >
        <PlusIcon size={20} weight={2.4} />
        <span className="fab-label">Add entry</span>
      </button>

      {composerFor ? (
        <EntryComposer
          boardSlug={board.slug}
          members={members}
          columnUserId={composerFor}
          onClose={() => setComposerFor(null)}
          onSaved={() => {
            setComposerFor(null);
            void load({ quiet: true });
          }}
        />
      ) : null}

      {editingEntry ? (
        <EntryComposer
          boardSlug={board.slug}
          members={members}
          columnUserId={editingEntry.authorId}
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSaved={() => {
            setEditingEntry(null);
            void load({ quiet: true });
          }}
        />
      ) : null}
    </main>
  );
}

function Column({
  member,
  entries,
  compact,
  onChanged,
  onEdit,
}: {
  member: MemberDto;
  entries: EntryDto[];
  compact: boolean;
  onChanged: () => void;
  onEdit: (entry: EntryDto) => void;
}) {
  return (
    <div className="min-w-0 flex-1">

      {entries.length === 0 ? (
        <p
          className="rounded-xl border-2 border-dashed border-current/20 px-2 py-6 text-center font-hand text-lg"
          style={{ color: "var(--board-fg-soft)" }}
        >
          Nothing yet
        </p>
      ) : (
        <ul className="space-y-4">
          {entries.map((entry) => (
            <li key={entry.id}>
              <EntryCard
                entry={entry}
                accent={member.accent}
                compact={compact}
                onChanged={onChanged}
                onEdit={onEdit}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** True on phone-width viewports, so cards can switch to their compact form. */
function useIsNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  const queryRef = useRef<MediaQueryList | null>(null);

  useEffect(() => {
    queryRef.current = window.matchMedia("(max-width: 640px)");
    const update = () => setNarrow(Boolean(queryRef.current?.matches));
    update();
    queryRef.current.addEventListener("change", update);
    return () => queryRef.current?.removeEventListener("change", update);
  }, []);

  return narrow;
}
