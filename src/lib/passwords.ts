import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { badRequest } from "./http";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./password-rules";

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

// scrypt comes with Node, so there is no password-hashing dependency to keep
// patched. These are the interactive-login parameters from the scrypt paper:
// ~16MB and ~100ms per hash, which is slow enough to make guessing expensive
// and fast enough that signing in feels instant.
const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

export { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from "./password-rules";

export function validatePassword(value: unknown): string {
  if (typeof value !== "string") throw badRequest("Enter a password.");
  // Only the ends are trimmed: spaces inside a passphrase are meaningful.
  const password = value.trim();
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw badRequest(`That is over ${MAX_PASSWORD_LENGTH} characters.`);
  }
  return password;
}

/** Produces `scrypt$N$r$p$salt$hash`, everything needed to check it later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scrypt(password, salt, KEY_LENGTH, PARAMS);
  return [
    "scrypt",
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

/**
 * Checks a password against a stored hash. Never throws on a malformed hash —
 * an unreadable record simply fails to match.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, n, r, p, salt, hash] = stored.split("$");
    if (scheme !== "scrypt") return false;

    const expected = Buffer.from(hash, "base64");
    const derived = await scrypt(password, Buffer.from(salt, "base64"), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: PARAMS.maxmem,
    });
    // Constant time, so a near-miss cannot be distinguished by how long it took.
    return expected.length === derived.length && timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

// --- Throttling -------------------------------------------------------------

type Attempt = { count: number; until: number };
const attempts = new Map<string, Attempt>();

const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60_000;

/**
 * A plain in-process counter, which is the right size of defence here: the app
 * runs as a single small service for a handful of people, and the cost of a
 * shared store would buy nothing. It slows down guessing against one account
 * without the complexity of a distributed limiter. Moving to several instances
 * would mean moving this into the database.
 */
export function throttleKeyedOn(key: string): void {
  const now = Date.now();
  const record = attempts.get(key);

  if (record && record.until > now && record.count >= MAX_ATTEMPTS) {
    const minutes = Math.ceil((record.until - now) / 60_000);
    throw badRequest(`Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }

  if (!record || record.until <= now) {
    attempts.set(key, { count: 1, until: now + WINDOW_MS });
  } else {
    record.count += 1;
  }

  // Keep the map from growing without bound on a long-lived instance.
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  }
}

/** Wipes the counter once a sign-in succeeds. */
export function clearThrottle(key: string): void {
  attempts.delete(key);
}
