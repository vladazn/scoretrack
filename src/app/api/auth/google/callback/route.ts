import { cookies } from "next/headers";
import { startSession } from "@/lib/auth";
import { appUrl } from "@/lib/config";
import { GOOGLE_STATE_COOKIE } from "@/lib/constants";
import { exchangeGoogleCode, findOrCreateGoogleUser, GOOGLE_ENABLED } from "@/lib/google";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function back(message: string) {
  return Response.redirect(`${appUrl()}/signin?error=${encodeURIComponent(message)}`, 303);
}

/** Where Google sends the browser back to. Completes the sign-in. */
export async function GET(request: Request) {
  if (!GOOGLE_ENABLED) return back("Google sign-in is not configured.");

  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const stored = jar.get(GOOGLE_STATE_COOKIE)?.value ?? "";
  // One attempt per redirect, whatever the outcome.
  jar.delete(GOOGLE_STATE_COOKIE);

  if (params.get("error")) return back("Google sign-in was cancelled.");

  const code = params.get("code");
  const state = params.get("state");
  const [expected, next = ""] = stored.split("|");

  if (!code || !state || !expected || state !== expected) {
    return back("That sign-in link did not match. Please try again.");
  }

  try {
    const identity = await exchangeGoogleCode(code);
    const user = await findOrCreateGoogleUser(identity);
    await startSession(user.id);
  } catch (error) {
    console.error("[google] sign-in failed:", error);
    return back(error instanceof Error ? error.message : "Google sign-in failed.");
  }

  // Only ever bounce to a path on this site, never to an absolute URL an
  // attacker could have put in the ?next= parameter.
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/boards";
  return Response.redirect(`${appUrl()}${safeNext}`, 303);
}
