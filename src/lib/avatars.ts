import sharp from "sharp";
import { AVATAR_EDGE, MAX_AVATAR_BYTES } from "./avatar-size";
import { badRequest } from "./http";
import { randomSlug } from "./ids";

export { AVATAR_EDGE, MAX_AVATAR_BYTES };

const ALLOWED = new Set(["jpeg", "jpg", "png", "webp", "gif", "avif", "heif", "tiff"]);

export async function processAvatar(input: Buffer): Promise<Buffer> {
  const pipeline = sharp(input, { failOn: "none" });

  const metadata = await pipeline.metadata().catch(() => null);
  if (!metadata?.format || !ALLOWED.has(metadata.format)) {
    throw badRequest("That file does not look like an image we can read.");
  }

  return (
    pipeline
      // Bakes in EXIF orientation and drops the rest of the metadata, GPS included.
      .rotate()
      .resize(AVATAR_EDGE, AVATAR_EDGE, {
        fit: "cover",
        // Dead centre. Pictures arrive already cropped square by the client,
        // so this is normally a straight resize; an attention or entropy
        // strategy would second-guess the crop the user just chose and push
        // faces off to one side.
        position: "centre",
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer()
  );
}

export function newAvatarKey(userId: string): string {
  return `avatars/${userId}/${randomSlug(12)}.jpg`;
}

/**
 * The URL the browser loads. The key changes on every upload, so the tail of
 * it doubles as a cache-buster and the route can cache hard.
 */
export function avatarUrlFor(user: { id: string; avatarKey: string | null }): string | null {
  if (!user.avatarKey) return null;
  return `/api/avatars/${user.id}?v=${user.avatarKey.slice(-10)}`;
}
