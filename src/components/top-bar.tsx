"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useIdentity } from "@/components/identity-provider";
import { PencilIcon } from "@/components/icons";
import { Avatar, Button, cx } from "@/components/ui";
import { UserSettings } from "@/components/user-settings";

export function TopBar({
  title,
  backHref,
  right,
  onDark = false,
}: {
  title?: string;
  backHref?: string;
  right?: React.ReactNode;
  onDark?: boolean;
}) {
  const { me, authMode, signOut } = useIdentity();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <>
      <header
        className={cx(
          "sticky top-0 z-30 flex items-center gap-2 px-2 py-2 backdrop-blur-sm sm:px-4",
          onDark ? "bg-black/25 text-cream" : "bg-cream/85 text-ink",
        )}
      >
        {backHref ? (
          <Link
            href={backHref}
            aria-label="Back"
            className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80 text-lg text-ink ring-2 ring-ink/10"
          >
            ←
          </Link>
        ) : (
          <Link href="/boards" className="shrink-0 font-title text-xl tracking-tight">
            Score<span className="text-coral">Track</span>
          </Link>
        )}

        {title ? (
          <h1 className="min-w-0 flex-1 truncate font-title text-lg sm:text-xl">
            {title}
          </h1>
        ) : (
          <span className="flex-1" />
        )}

        {right}

        {me ? (
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="press flex items-center gap-1.5 rounded-full bg-white/80 py-1 pl-1 pr-2 ring-2 ring-ink/10"
            >
              <Avatar emoji={me.avatarEmoji} color={me.avatarColor} src={me.avatarUrl} size={28} />
              <span className="hidden max-w-[9ch] truncate font-display text-sm font-semibold text-ink sm:inline">
                @{me.username}
              </span>
              <span aria-hidden className="text-ink/50">▾</span>
            </button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-full z-40 mt-2 w-60 overflow-hidden rounded-2xl bg-white p-1.5 shadow-[var(--shadow-lift)] ring-1 ring-ink/10"
              >
                <div className="flex items-center gap-2 px-2 py-2">
                  <Avatar emoji={me.avatarEmoji} color={me.avatarColor} src={me.avatarUrl} size={36} />
                  <div className="min-w-0">
                    <p className="truncate font-display font-semibold text-ink">@{me.username}</p>
                    <p className="truncate text-xs text-ink/50">{me.email}</p>
                  </div>
                </div>

                <MenuItem
                  onClick={() => {
                    setMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                >
                  <PencilIcon size={15} />
                  Username &amp; photo
                </MenuItem>

                <MenuItem onClick={() => { setMenuOpen(false); router.push("/boards"); }}>
                  🗂️ All boards
                </MenuItem>

                {authMode === "demo" ? (
                  <MenuItem onClick={() => { setMenuOpen(false); router.push("/signin"); }}>
                    🔄 Switch person in this window
                  </MenuItem>
                ) : null}

                <MenuItem onClick={() => { setMenuOpen(false); router.push("/lite"); }}>
                  📟 Tiny-screen version
                </MenuItem>

                <MenuItem
                  danger
                  onClick={async () => {
                    setMenuOpen(false);
                    await signOut();
                    router.push("/signin");
                  }}
                >
                  👋 Sign out
                </MenuItem>
              </div>
            ) : null}
          </div>
        ) : (
          <Button size="sm" onClick={() => router.push("/signin")}>
            Sign in
          </Button>
        )}
      </header>

      {settingsOpen ? <UserSettings onClose={() => setSettingsOpen(false)} /> : null}
    </>
  );
}

function MenuItem({
  children,
  onClick,
  danger = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cx(
        "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition-colors",
        danger ? "text-coral hover:bg-coral/10" : "text-ink/80 hover:bg-ink/5",
      )}
    >
      {children}
    </button>
  );
}
