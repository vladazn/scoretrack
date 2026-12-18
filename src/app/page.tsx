"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useIdentity } from "@/components/identity-provider";
import { Sticker } from "@/components/ui";

export default function Home() {
  const { me, ready } = useIdentity();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    router.replace(me ? "/boards" : "/signin");
  }, [me, ready, router]);

  return (
    <main className="grid min-h-dvh place-items-center bg-cream px-4">
      <div className="text-center">
        <Sticker slug="disco-ball" size={72} className="mx-auto animate-pulse" />
        <h1 className="mt-4 font-title text-4xl text-ink">
          Score<span className="text-coral">Track</span>
        </h1>
        <p className="mt-1 font-hand text-xl text-ink/50">Warming up the sticker drawer…</p>
      </div>
    </main>
  );
}
