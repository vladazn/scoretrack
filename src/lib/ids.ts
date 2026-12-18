import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// URL-safe alphabet without look-alike characters, so a slug can be read out
// loud over the phone without ambiguity.
const SLUG_ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz";

export function randomSlug(length = 10): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  return out;
}

/** A high-entropy token for sessions, magic links and invites. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * Tokens are stored as a keyed hash, never in plaintext, so a database leak
 * does not hand out live sessions. AUTH_SECRET keys the hash.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(`${authSecret()}:${token}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET must be set to at least 16 characters in production.");
    }
    return "scoretrack-development-secret";
  }
  return secret;
}

/** Deterministic pseudo-random float in [0, 1) from a string. */
export function hashFloat(seed: string): number {
  const digest = createHash("sha256").update(seed).digest();
  return digest.readUInt32BE(0) / 0x1_0000_0000;
}
