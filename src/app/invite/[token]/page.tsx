"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { Avatar, Banner, Button, Sticker, Spinner } from "@/components/ui";
import { api } from "@/lib/client";
import type { MeDto } from "@/lib/types";

type InvitePreview = {
  boardName: string;
  boardTagline: string | null;
  boardSlug: string | null;
  invitedBy: string;
  invitedByEmoji: string;
  invitedByColor: string;
  invitedByAvatarUrl: string | null;
  addressedTo: string | null;
  status: string;
  expired: boolean;
  alreadyMember: boolean;
};

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const router = useRouter();
  const { me, ready } = useIdentity();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<{ invite: InvitePreview; me: MeDto | null }>(
        `/api/invites/${token}`,
      );
      setPreview(data.invite);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That invite link is not valid.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!ready) return;
    void load();
  }, [ready, load]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ boardSlug: string }>(`/api/invites/${token}`, { method: "POST" });
      router.push(`/b/${data.boardSlug}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not join that board.");
      setBusy(false);
    }
  }

  if (loading || !ready) {
    return (
      <main className="grid min-h-dvh place-items-center bg-cream">
        <Spinner label="Checking the invite…" />
      </main>
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-cream px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <div aria-hidden className="mb-4 flex justify-center gap-3">
          <Sticker slug="cheers-clink" size={56} className="-rotate-12" />
          <Sticker slug="movie-ticket" size={56} className="rotate-6" />
        </div>

        {!preview ? (
          <>
            <h1 className="font-display text-2xl font-bold text-ink">Invite not found</h1>
            <p className="mt-2 text-ink/60">{error}</p>
            <Link href="/boards" className="mt-5 inline-block">
              <Button variant="secondary">Go to your boards</Button>
            </Link>
          </>
        ) : (
          <div className="rounded-3xl bg-white p-6 ring-2 ring-ink/10">
            <div className="flex items-center justify-center gap-2">
              <Avatar
                emoji={preview.invitedByEmoji}
                color={preview.invitedByColor}
                src={preview.invitedByAvatarUrl}
                size={40}
              />
              <span className="font-display font-bold text-ink">@{preview.invitedBy}</span>
            </div>

            <p className="mt-3 text-ink/60">invited you to keep score on</p>
            <h1 className="mt-1 font-display text-2xl font-bold leading-tight text-ink">
              {preview.boardName}
            </h1>
            {preview.boardTagline ? (
              <p className="mt-1 font-hand text-xl text-ink/55">{preview.boardTagline}</p>
            ) : null}

            {error ? (
              <div className="mt-4">
                <Banner>{error}</Banner>
              </div>
            ) : null}

            <div className="mt-6">
              {preview.alreadyMember && preview.boardSlug ? (
                <Link href={`/b/${preview.boardSlug}`}>
                  <Button size="lg" className="w-full">
                    You are already in — open the board
                  </Button>
                </Link>
              ) : preview.expired ? (
                <p className="font-semibold text-coral">
                  This invite expired. Ask @{preview.invitedBy} for a fresh one.
                </p>
              ) : preview.status === "revoked" ? (
                <p className="font-semibold text-coral">This invite was withdrawn.</p>
              ) : preview.status === "accepted" ? (
                <p className="font-semibold text-ink/60">This invite has already been used.</p>
              ) : !me ? (
                <>
                  <p className="mb-3 text-sm text-ink/55">
                    {preview.addressedTo
                      ? `Addressed to ${preview.addressedTo}.`
                      : "Sign in to accept."}
                  </p>
                  <Link href={`/signin?next=/invite/${token}`}>
                    <Button size="lg" className="w-full">
                      Sign in to accept
                    </Button>
                  </Link>
                </>
              ) : (
                <>
                  <Button size="lg" className="w-full" onClick={accept} disabled={busy}>
                    {busy ? "Joining…" : "Join the board"}
                  </Button>
                  <p className="mt-2 text-xs text-ink/45">
                    Joining as <strong className="text-ink/70">@{me.username}</strong>
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
