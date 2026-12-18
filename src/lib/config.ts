export {
  SESSION_COOKIE,
  DEMO_USER_HEADER,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_ENTRY,
} from "./constants";

export type AuthMode = "demo" | "magic";

export const AUTH_MODE: AuthMode = process.env.AUTH_MODE === "magic" ? "magic" : "demo";

export const IS_DEMO = AUTH_MODE === "demo";

/** Google sign-in rides alongside whichever mode is set, when configured. */
export const GOOGLE_SIGN_IN = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
);

export function appUrl(): string {
  const raw = process.env.APP_URL ?? "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export const SESSION_TTL_DAYS = 60;
export const MAGIC_LINK_TTL_MINUTES = 20;
export const INVITE_TTL_DAYS = 14;

export const PHOTO_MAX_EDGE = 2000;
export const THUMB_MAX_EDGE = 600;
