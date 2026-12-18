import { db } from "@/lib/db";
import { requireUser, toMeDto, USER_FIELDS } from "@/lib/auth";
import { MAX_AVATAR_BYTES, newAvatarKey, processAvatar } from "@/lib/avatars";
import { badRequest, route } from "@/lib/http";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Uploads a profile picture. The file is cropped to a 256px square and only
 * that is stored — the original is thrown away before anything is written, so
 * no full-size photo of anybody's face ends up in the bucket.
 */
export async function POST(request: Request) {
  return route(async () => {
    const me = await requireUser();

    const form = await request.formData().catch(() => null);
    if (!form) throw badRequest("Expected a multipart upload.");

    const file = form.get("avatar");
    if (!(file instanceof File)) throw badRequest("No image in that upload.");
    if (file.size > MAX_AVATAR_BYTES) {
      throw badRequest(`That image is too big; the limit is ${MAX_AVATAR_BYTES / 1_048_576}MB.`);
    }

    const square = await processAvatar(Buffer.from(await file.arrayBuffer()));

    const store = storage();
    const key = newAvatarKey(me.id);
    await store.put(key, square, "image/jpeg");

    const previous = me.avatarKey;
    const updated = await db.user.update({
      where: { id: me.id },
      data: { avatarKey: key },
      select: USER_FIELDS,
    });

    // Only after the row points at the new object; a failure here costs a
    // stray file, not a broken avatar.
    if (previous && previous !== key) {
      await store
        .delete(previous)
        .catch((error) => console.warn(`[avatars] could not delete ${previous}:`, error));
    }

    return { me: toMeDto(updated) };
  });
}

/** Drops the picture and falls back to the emoji avatar. */
export async function DELETE() {
  return route(async () => {
    const me = await requireUser();

    const updated = await db.user.update({
      where: { id: me.id },
      data: { avatarKey: null },
      select: USER_FIELDS,
    });

    if (me.avatarKey) {
      await storage()
        .delete(me.avatarKey)
        .catch((error) => console.warn(`[avatars] could not delete ${me.avatarKey}:`, error));
    }

    return { me: toMeDto(updated) };
  });
}
