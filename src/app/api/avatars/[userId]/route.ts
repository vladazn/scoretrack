import { getCurrentUser, USER_FIELDS } from "@/lib/auth";
import { IS_DEMO } from "@/lib/config";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ userId: string }> };

/**
 * Serves an uploaded avatar to anyone signed in. The URL carries a `v=` taken
 * from the storage key, which changes on every upload, so the response can be
 * cached hard without ever going stale.
 */
export async function GET(request: Request, { params }: Ctx) {
  const url = new URL(request.url);

  // An <img> cannot send the demo identity header; see /api/photos/[id]/raw.
  let viewer = await getCurrentUser().catch(() => null);
  const as = url.searchParams.get("as");
  if (IS_DEMO && as && !viewer) {
    viewer = await db.user.findUnique({ where: { id: as }, select: USER_FIELDS });
  }
  if (!viewer) return new Response("Sign in first.", { status: 401 });

  const { userId } = await params;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { avatarKey: true },
  });
  if (!user?.avatarKey) return new Response("Not found.", { status: 404 });

  const object = await storage().get(user.avatarKey);
  if (!object) return new Response("Not found.", { status: 404 });

  return new Response(new Uint8Array(object.body), {
    headers: {
      "content-type": object.contentType,
      "content-length": String(object.size),
      "cache-control": "private, max-age=604800, immutable",
    },
  });
}
