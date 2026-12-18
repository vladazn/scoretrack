import { cookies } from "next/headers";
import { GOOGLE_ENABLED, googleAuthUrl } from "@/lib/google";
import { appUrl } from "@/lib/config";
import { randomToken } from "@/lib/ids";
import { GOOGLE_STATE_COOKIE } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Kicks off the Google sign-in redirect. */
export async function GET(request: Request) {
  if (!GOOGLE_ENABLED) {
    return Response.redirect(`${appUrl()}/signin?error=google-unavailable`, 303);
  }

  const next = new URL(request.url).searchParams.get("next") ?? "";
  // The state is the CSRF defence: it is minted here, kept in a cookie the
  // callback can read, and compared on the way back, so a code replayed from
  // anywhere else has nothing to match.
  const state = randomToken();

  const jar = await cookies();
  jar.set(GOOGLE_STATE_COOKIE, `${state}|${next}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl().startsWith("https://"),
    path: "/",
    maxAge: 600,
  });

  return Response.redirect(googleAuthUrl(state), 303);
}
