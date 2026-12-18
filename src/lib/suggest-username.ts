import { db } from "./db";
import { randomUsername } from "./names";
import { USERNAME_MAX } from "./username";

/**
 * Picks a handle nobody has yet. Tries fresh silly combinations first, then
 * falls back to suffixing digits, so this always terminates.
 */
export async function suggestUsername(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = randomUsername();
    const taken = await db.user.findUnique({
      where: { username: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }

  const base = randomUsername().slice(0, USERNAME_MAX - 5);
  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate = `${base}${Math.floor(Math.random() * 9999)}`;
    const taken = await db.user.findUnique({
      where: { username: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }

  // Astronomically unlikely; keeps the type honest rather than looping forever.
  return `guest${Date.now().toString(36)}`.slice(0, USERNAME_MAX);
}

/** A handful of free handles, for the "pick a name" step on sign-up. */
export async function suggestUsernames(count = 5): Promise<string[]> {
  const out: string[] = [];
  while (out.length < count) {
    const candidate = await suggestUsername();
    if (!out.includes(candidate)) out.push(candidate);
  }
  return out;
}
