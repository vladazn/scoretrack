import { db } from "./db";
import { USER_FIELDS, type SessionUser } from "./auth";
import { appUrl } from "./config";
import { randomAvatar } from "./names";
import { suggestUsername } from "./suggest-username";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const VALID_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";

/** The button only appears when the deployment actually has credentials. */
export const GOOGLE_ENABLED = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

/** Must match a redirect URI registered on the OAuth client, exactly. */
export function googleRedirectUri(): string {
  return `${appUrl()}/api/auth/google/callback`;
}

export function googleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    // We only need identity, so never ask for a refresh token.
    prompt: "select_account",
  });
  return `${AUTH_ENDPOINT}?${params}`;
}

type IdTokenClaims = {
  iss: string;
  aud: string;
  exp: number;
  sub: string;
  email?: string;
  email_verified?: boolean | string;
};

/**
 * Reads the claims out of an id_token without checking its signature.
 *
 * That is sound *only* in this position: the token was just fetched by us,
 * over TLS, straight from Google's token endpoint, in exchange for a code we
 * issued the state for. It never passed through the browser, so there is
 * nothing for a signature to protect against here, and verifying it would
 * mean shipping a JWKS client and its cache. If this token ever starts
 * arriving by any other route (an implicit flow, a client-side hand-off), the
 * signature MUST be verified against Google's JWKS before it is trusted.
 */
function readIdToken(idToken: string): IdTokenClaims {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed id_token from Google.");
  const payload = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(
    "utf8",
  );
  return JSON.parse(payload) as IdTokenClaims;
}

export type GoogleIdentity = { sub: string; email: string };

/** Trades the one-time code for the signed-in person's verified email. */
export async function exchangeGoogleCode(code: string): Promise<GoogleIdentity> {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[google] token exchange failed:", response.status, detail);
    throw new Error("Google would not complete that sign-in.");
  }

  const data = (await response.json()) as { id_token?: string };
  if (!data.id_token) throw new Error("Google did not return an identity token.");

  const claims = readIdToken(data.id_token);

  if (!VALID_ISSUERS.has(claims.iss)) throw new Error("That token was not issued by Google.");
  if (claims.aud !== GOOGLE_CLIENT_ID) throw new Error("That token was issued for another app.");
  if (claims.exp * 1000 < Date.now()) throw new Error("That sign-in took too long. Try again.");

  const email = claims.email?.trim().toLowerCase();
  // An unverified address would let anyone claim somebody else's account by
  // signing up to Google with their address.
  const verified = claims.email_verified === true || claims.email_verified === "true";
  if (!email || !verified) {
    throw new Error("That Google account has no verified email address.");
  }

  return { sub: claims.sub, email };
}

/**
 * Matches a Google identity to an account.
 *
 * The Google subject id is the durable key — people change the email on a
 * Google account — but on the first sign-in we match by verified email so
 * that someone who started with a magic link keeps their boards and entries
 * instead of silently getting a second, empty account.
 */
export async function findOrCreateGoogleUser({
  sub,
  email,
}: GoogleIdentity): Promise<SessionUser> {
  const linked = await db.user.findUnique({ where: { googleSub: sub }, select: USER_FIELDS });
  if (linked) return linked;

  const byEmail = await db.user.findUnique({ where: { email }, select: USER_FIELDS });
  if (byEmail) {
    await db.user.update({ where: { id: byEmail.id }, data: { googleSub: sub } });
    return byEmail;
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.user.create({
        data: { email, googleSub: sub, username: await suggestUsername(), ...randomAvatar() },
        select: USER_FIELDS,
      });
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
      const raced =
        (await db.user.findUnique({ where: { googleSub: sub }, select: USER_FIELDS })) ??
        (await db.user.findUnique({ where: { email }, select: USER_FIELDS }));
      if (raced) return raced;
    }
  }
  throw new Error(`Could not create an account for ${email}.`);
}
