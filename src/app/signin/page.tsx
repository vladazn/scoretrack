"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { Avatar, Banner, Button, Field, Sticker, inputClass, cx } from "@/components/ui";
import { api } from "@/lib/client";
import type { MeDto } from "@/lib/types";

type DemoUser = MeDto & { boardCount: number };

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignIn />
    </Suspense>
  );
}

function SignIn() {
  const { me, authMode, ready, becomeUser, refresh } = useIdentity();
  const router = useRouter();
  const next = useSearchParams().get("next");

  return (
    <main className="min-h-dvh bg-cream">
      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-10">
        <Hero />

        {!ready ? (
          <p className="mt-8 text-center text-ink/50">One moment…</p>
        ) : authMode === "demo" ? (
          <DemoSignIn
            me={me}
            onPick={async (userId) => {
              await becomeUser(userId);
              router.push(next ?? "/boards");
            }}
            onCreated={async () => {
              await refresh();
              router.push(next ?? "/boards");
            }}
          />
        ) : (
          <RealSignIn next={next} />
        )}

        <p className="mt-10 text-center text-sm text-ink/40">
          Tiny screen?{" "}
          <Link href="/lite" className="font-semibold underline underline-offset-2">
            Use the text-only version
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

function Hero() {
  return (
    <div className="relative text-center">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 flex justify-center gap-6 opacity-90">
        <Sticker slug="beer-mug" size={56} className="-rotate-12" />
        <Sticker slug="film-clapper" size={56} className="rotate-6" />
        <Sticker slug="airplane" size={56} className="-rotate-3" />
      </div>
      <h1 className="pt-16 font-title text-5xl tracking-tight text-ink sm:text-6xl">
        Score<span className="text-coral">Track</span>
      </h1>
      <p className="mx-auto mt-2 max-w-sm font-hand text-xl text-ink/60">
        Two columns. Many stickers. One ongoing argument.
      </p>
    </div>
  );
}

function DemoSignIn({
  me,
  onPick,
  onCreated,
}: {
  me: MeDto | null;
  onPick: (userId: string) => Promise<void>;
  onCreated: () => Promise<void>;
}) {
  const [users, setUsers] = useState<DemoUser[] | null>(null);
  const [suggestion, setSuggestion] = useState("");
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ users: DemoUser[]; suggestion: string }>("/api/auth/demo");
      setUsers(data.users);
      setSuggestion(data.suggestion);
      setUsername((current) => current || data.suggestion);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load accounts.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      await api<{ me: MeDto }>("/api/auth/demo", {
        method: "POST",
        body: { username, email: email || undefined },
      });
      await onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create that account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 space-y-5">
      <div className="rounded-2xl bg-sky/15 px-4 py-3 text-sm text-[#0b4f66] ring-1 ring-sky/40">
        <p className="font-display font-bold">Local demo — no passwords, no email.</p>
        <p className="mt-1 leading-relaxed">
          Whoever you pick here is remembered <strong>for this browser window only</strong>. Open a
          second window, pick the other person, and you can watch both sides of a board at once.
        </p>
      </div>

      {error ? <Banner>{error}</Banner> : null}

      {users === null ? (
        <p className="text-center text-ink/50">Loading accounts…</p>
      ) : (
        <>
          {users.length ? (
            <div>
              <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wide text-ink/50">
                Be someone
              </h2>
              <ul className="space-y-2">
                {users.map((user) => (
                  <li key={user.id}>
                    <button
                      type="button"
                      onClick={() => void onPick(user.id)}
                      className={cx(
                        "press flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-2 transition-shadow",
                        me?.id === user.id
                          ? "ring-blurple shadow-[var(--shadow-card)]"
                          : "ring-ink/10 hover:ring-ink/25",
                      )}
                    >
                      <Avatar emoji={user.avatarEmoji} color={user.avatarColor} src={user.avatarUrl} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display font-bold text-ink">
                          @{user.username}
                        </span>
                        <span className="block truncate text-xs text-ink/45">
                          {user.boardCount} board{user.boardCount === 1 ? "" : "s"} · {user.email}
                        </span>
                      </span>
                      {me?.id === user.id ? (
                        <span className="shrink-0 rounded-full bg-blurple/15 px-2 py-0.5 text-xs font-bold text-blurple">
                          this window
                        </span>
                      ) : (
                        <span aria-hidden className="shrink-0 text-ink/30">→</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {creating ? (
            <div className="space-y-3 rounded-2xl bg-white p-4 ring-2 ring-ink/10">
              <Field label="Username" hint="Autogenerated and silly. Change it to whatever you like.">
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
                  <Button variant="secondary" onClick={() => setUsername(suggestion)} aria-label="Use suggestion">
                    🎲
                  </Button>
                </div>
              </Field>

              <Field label="Email (optional)" hint="Only an identifier in the demo. Nothing is ever sent.">
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={`${username || "someone"}@demo.local`}
                  autoCapitalize="none"
                  className={inputClass}
                />
              </Field>

              <div className="flex justify-between gap-2 pt-1">
                <Button variant="ghost" onClick={() => setCreating(false)}>Back</Button>
                <Button onClick={create} disabled={busy || !username.trim()}>
                  {busy ? "Creating…" : "Create and use"}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" size="lg" className="w-full" onClick={() => setCreating(true)}>
              ➕ New person
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function RealSignIn({ next }: { next: string | null }) {
  const { googleSignIn } = useIdentity();
  const params = useSearchParams();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));

  const router = useRouter();
  const { refresh } = useIdentity();
  const isEmail = identifier.includes("@") && identifier.includes(".");

  async function sendLink() {
    if (!isEmail) {
      setError("A sign-in link needs an email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ sentTo: string }>("/api/auth/magic", {
        method: "POST",
        body: { email: identifier },
      });
      setSent(data.sentTo);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send that link.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPassword() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: { identifier, password },
      });
      await refresh();
      router.push(next ?? "/boards");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign you in.");
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="mt-8 space-y-3 rounded-2xl bg-white p-5 text-center ring-2 ring-ink/10">
        <p className="text-4xl">📬</p>
        <h2 className="font-title text-2xl text-ink">Check your email</h2>
        <p className="text-ink/60">
          We sent a sign-in link to <strong className="text-ink">{sent}</strong>. It works once and
          expires in 20 minutes.
        </p>
        <Button variant="ghost" onClick={() => setSent(null)}>Use a different address</Button>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-4 rounded-2xl bg-white p-5 ring-2 ring-ink/10">
      {error ? <Banner>{error}</Banner> : null}

      {googleSignIn ? (
        <>
          <a
            href={`/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="press flex w-full items-center justify-center gap-3 rounded-full bg-white px-5 py-3 font-display font-semibold text-ink ring-2 ring-ink/15 hover:ring-ink/30"
          >
            <GoogleMark />
            Continue with Google
          </a>
          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-ink/35">
            <span className="h-px flex-1 bg-ink/10" />
            or
            <span className="h-px flex-1 bg-ink/10" />
          </div>
        </>
      ) : null}

      <Field label={usePassword ? "Email or username" : "Email"}>
        <input
          data-autofocus
          type={usePassword ? "text" : "email"}
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder={usePassword ? "you@example.com or @handle" : "you@example.com"}
          autoCapitalize="none"
          autoComplete={usePassword ? "username" : "email"}
          className={inputClass}
          onKeyDown={(event) => {
            if (event.key === "Enter" && identifier && !usePassword) void sendLink();
          }}
        />
      </Field>

      {usePassword ? (
        <>
          <Field label="Password">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
              onKeyDown={(event) => {
                if (event.key === "Enter" && identifier && password) void signInWithPassword();
              }}
            />
          </Field>
          <Button
            size="lg"
            className="w-full"
            onClick={signInWithPassword}
            disabled={busy || !identifier || !password}
          >
            {busy ? "Signing in…" : "Sign in"}
          </Button>
          <button
            type="button"
            onClick={() => { setUsePassword(false); setError(null); }}
            className="w-full text-sm font-semibold text-ink/50 hover:text-ink"
          >
            Email me a link instead
          </button>
        </>
      ) : (
        <>
          <Button size="lg" className="w-full" onClick={sendLink} disabled={busy || !identifier}>
            {busy ? "Sending…" : "Email me a link"}
          </Button>
          <button
            type="button"
            onClick={() => { setUsePassword(true); setError(null); }}
            className="w-full text-sm font-semibold text-ink/50 hover:text-ink"
          >
            I have a password
          </button>
          <p className="text-center text-xs text-ink/40">
            No password needed — the link signs you straight in. You can add one later in your
            profile.
          </p>
        </>
      )}
    </div>
  );
}

/** Google's wordmark colours, so the button is recognisable at a glance. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.7 30.1 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.2-.4-4.6H24v9.1h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.1 5.5c4.2-3.8 6.6-9.5 6.6-16.1z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.3 0 20 0 24s1 7.7 2.6 10.8l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.3-4.5 2.1-8.8 2.1-6.4 0-11.7-3.7-13.6-9.1l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}
