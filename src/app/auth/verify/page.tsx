"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { Button, Sticker, Spinner } from "@/components/ui";
import { api } from "@/lib/client";
import type { MeDto } from "@/lib/types";

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <Verify />
    </Suspense>
  );
}

function Verify() {
  const token = useSearchParams().get("token");
  const router = useRouter();
  const { refresh } = useIdentity();
  const [error, setError] = useState<string | null>(null);
  const attempted = useRef(false);

  useEffect(() => {
    // Magic links are single use, so guard against React's double-invoke in
    // development burning the token before the first call resolves.
    if (attempted.current) return;
    attempted.current = true;

    if (!token) {
      setError("That link is missing its token.");
      return;
    }

    void (async () => {
      try {
        const data = await api<{ me: MeDto; boardSlug: string | null }>("/api/auth/verify", {
          method: "POST",
          body: { token },
        });
        await refresh();
        router.replace(data.boardSlug ? `/b/${data.boardSlug}` : "/boards");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not sign you in.");
      }
    })();
  }, [token, refresh, router]);

  return (
    <main className="grid min-h-dvh place-items-center bg-cream px-4">
      <div className="max-w-sm text-center">
        {error ? (
          <>
            <Sticker slug="broken-heart" size={64} className="mx-auto" />
            <h1 className="mt-3 font-display text-xl font-bold text-ink">{error}</h1>
            <Link href="/signin" className="mt-5 inline-block">
              <Button>Get a new link</Button>
            </Link>
          </>
        ) : (
          <Spinner label="Signing you in…" />
        )}
      </div>
    </main>
  );
}
