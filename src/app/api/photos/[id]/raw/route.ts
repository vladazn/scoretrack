import { getCurrentUser, USER_FIELDS } from "@/lib/auth";
import { IS_DEMO } from "@/lib/config";
import { db } from "@/lib/db";
import { requirePhoto } from "@/lib/photos";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Streams photo bytes for board members. This is the only path with local-disk
 * storage; with Cloud Storage the client normally gets a signed URL instead and
 * this stays as the fallback. `?v=` picks which rendition: the current display
 * version by default, or `thumb` / `original`.
 */
export async function GET(request: Request, { params }: Ctx) {
  const url = new URL(request.url);

  // An <img> tag cannot send the demo identity header, and the session cookie
  // is shared across windows, so demo mode accepts the identity here instead.
  // Never honoured outside AUTH_MODE=demo.
  let me = await getCurrentUser().catch(() => null);
  const as = url.searchParams.get("as");
  if (IS_DEMO && as) {
    const demoUser = await db.user.findUnique({ where: { id: as }, select: USER_FIELDS });
    if (demoUser) me = demoUser;
  }
  if (!me) return new Response("Sign in first.", { status: 401 });

  const { id } = await params;
  const photo = await requirePhoto(id, me.id).catch(() => null);
  if (!photo) return new Response("Not found.", { status: 404 });

  const key =
    url.searchParams.get("v") === "thumb"
      ? (photo.thumbKey ?? photo.originalKey)
      : photo.originalKey;

  const object = await storage().get(key);
  if (!object) return new Response("Not found.", { status: 404 });

  return new Response(new Uint8Array(object.body), {
    headers: {
      "content-type": object.contentType,
      "content-length": String(object.size),
      // Photos are immutable once uploaded, but the bytes are private to the
      // board, so this must never reach a shared cache.
      "cache-control": "private, max-age=86400",
    },
  });
}
