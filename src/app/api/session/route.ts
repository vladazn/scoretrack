import { getCurrentUser, toMeDto } from "@/lib/auth";
import { AUTH_MODE, GOOGLE_SIGN_IN } from "@/lib/config";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Who am I, and which sign-in flow is this deployment running? */
export async function GET() {
  return route(async () => ({
    authMode: AUTH_MODE,
    googleSignIn: GOOGLE_SIGN_IN,
    me: await getCurrentUser().then((me) => (me ? toMeDto(me) : null)),
  }));
}
