import { db } from "./db";
import { badRequest } from "./http";

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;

// Anything that is or could become a top-level route, so @handles can never
// collide with a URL path.
const RESERVED = new Set([
  "admin", "api", "auth", "b", "board", "boards", "help", "invite", "invites",
  "lite", "login", "logout", "me", "new", "profile", "root", "settings",
  "signin", "signout", "signup", "static", "stickers", "support", "u", "user",
  "users", "scoretrack", "about", "terms", "privacy", "null", "undefined",
]);

/**
 * Instagram-style rules: lowercase letters, digits, underscore and period;
 * no leading/trailing period and no two periods in a row.
 */
export function validateUsername(raw: unknown): string {
  if (typeof raw !== "string") throw badRequest("Username is required.");
  const username = raw.trim().toLowerCase().replace(/^@+/, "");

  if (username.length < USERNAME_MIN) {
    throw badRequest(`Username must be at least ${USERNAME_MIN} characters.`);
  }
  if (username.length > USERNAME_MAX) {
    throw badRequest(`Username must be ${USERNAME_MAX} characters or fewer.`);
  }
  if (!/^[a-z0-9._]+$/.test(username)) {
    throw badRequest("Username can only use letters, numbers, underscores and periods.");
  }
  if (username.startsWith(".") || username.endsWith(".")) {
    throw badRequest("Username cannot start or end with a period.");
  }
  if (username.includes("..")) {
    throw badRequest("Username cannot contain two periods in a row.");
  }
  if (RESERVED.has(username)) {
    throw badRequest("That username is reserved. Pick another.");
  }
  return username;
}

export async function isUsernameAvailable(username: string, exceptUserId?: string): Promise<boolean> {
  const existing = await db.user.findUnique({
    where: { username },
    select: { id: true },
  });
  return !existing || existing.id === exceptUserId;
}

/** Validates, then asserts the handle is free. */
export async function claimUsername(raw: unknown, exceptUserId?: string): Promise<string> {
  const username = validateUsername(raw);
  if (!(await isUsernameAvailable(username, exceptUserId))) {
    throw badRequest(`@${username} is taken. Try another.`);
  }
  return username;
}

export function normaliseHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, "");
}

export function looksLikeEmail(raw: string): boolean {
  return raw.includes("@") && !raw.trim().startsWith("@");
}
