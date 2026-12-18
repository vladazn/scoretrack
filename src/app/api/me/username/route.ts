import { getCurrentUser } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { suggestUsernames } from "@/lib/suggest-username";
import { isUsernameAvailable, normaliseHandle, validateUsername } from "@/lib/username";

export const dynamic = "force-dynamic";

/**
 * Handle availability, plus a few fresh suggestions for the re-roll button.
 * `?check=<handle>` returns whether it is free and why not, without reserving.
 */
export async function GET(request: Request) {
  return route(async () => {
    const me = await getCurrentUser();
    const check = new URL(request.url).searchParams.get("check");

    let availability: { username: string; available: boolean; reason: string | null } | null = null;
    if (check) {
      const normalised = normaliseHandle(check);
      try {
        const username = validateUsername(normalised);
        availability = {
          username,
          available: await isUsernameAvailable(username, me?.id),
          reason: null,
        };
      } catch (error) {
        availability = {
          username: normalised,
          available: false,
          reason: error instanceof ApiError ? error.message : "That username will not work.",
        };
      }
    }

    return { availability, suggestions: await suggestUsernames(5) };
  });
}
