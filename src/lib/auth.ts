import { cookies, headers } from "next/headers";
import { db } from "./db";
import {
  DEMO_USER_HEADER,
  IS_DEMO,
  SESSION_COOKIE,
  SESSION_TTL_DAYS,
} from "./config";
import { avatarUrlFor } from "./avatars";
import { hashToken, randomToken } from "./ids";
import { randomAvatar } from "./names";
import type { MeDto } from "./types";
import { suggestUsername } from "./suggest-username";
import { unauthorized } from "./http";

export type SessionUser = {
  id: string;
  email: string;
  username: string;
  avatarEmoji: string;
  avatarColor: string;
  avatarKey: string | null;
  /** Server-side only — never widened into a DTO. See toMeDto. */
  googleSub: string | null;
  passwordHash: string | null;
};

export const USER_FIELDS = {
  googleSub: true,
  passwordHash: true,
  id: true,
  email: true,
  username: true,
  avatarEmoji: true,
  avatarColor: true,
  avatarKey: true,
} as const;

/**
 * Narrows an account to what the browser is allowed to see.
 *
 * The secrets are destructured out by name rather than filtered, so adding a
 * sensitive column to USER_FIELDS later fails the type check here instead of
 * silently serialising it to the client.
 */
export function toMeDto(user: SessionUser): MeDto {
  const { avatarKey, googleSub, passwordHash, ...safe } = user;
  return {
    ...safe,
    avatarUrl: avatarUrlFor({ id: user.id, avatarKey }),
    hasGoogle: Boolean(googleSub),
    hasPassword: Boolean(passwordHash),
  };
}

/**
 * Resolves who is making the current request.
 *
 * Two mechanisms, in priority order:
 *
 *  1. Demo mode only — the `x-scoretrack-demo-user` header. The browser keeps
 *     the chosen user id in sessionStorage, which is per-window, so two windows
 *     of the same browser can act as two different people. That is what lets
 *     the local demo show both sides of a board interacting. Ignored outright
 *     unless AUTH_MODE=demo.
 *  2. The session cookie, which is the only mechanism in production and the
 *     one the no-JS /lite views use.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  if (IS_DEMO) {
    const headerList = await headers();
    const demoUserId = headerList.get(DEMO_USER_HEADER);
    if (demoUserId) {
      const user = await db.user.findUnique({
        where: { id: demoUserId },
        select: USER_FIELDS,
      });
      if (user) return user;
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiresAt: true, user: { select: USER_FIELDS } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) return null;

  return session.user;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return user;
}

/** Issues a session and writes the cookie. Route handlers / actions only. */
export async function startSession(userId: string): Promise<void> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000);
  const headerList = await headers();

  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt,
      userAgent: headerList.get("user-agent")?.slice(0, 255) ?? null,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  cookieStore.delete(SESSION_COOKIE);
}

/**
 * Finds the account for an email address, creating it with a free silly handle
 * if this is their first time.
 */
export async function findOrCreateUser(email: string): Promise<SessionUser> {
  const existing = await db.user.findUnique({ where: { email }, select: USER_FIELDS });
  if (existing) return existing;

  // Two requests for a brand-new address could race on the handle; retry on
  // the unique-constraint violation rather than locking.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.user.create({
        data: { email, username: await suggestUsername(), ...randomAvatar() },
        select: USER_FIELDS,
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "P2002") throw error;
      const raced = await db.user.findUnique({ where: { email }, select: USER_FIELDS });
      if (raced) return raced;
    }
  }
  throw new Error(`Could not create an account for ${email}.`);
}
