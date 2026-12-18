import { db } from "./db";
import { notFound } from "./http";
import { randomSlug } from "./ids";
import { storage } from "./storage";

/**
 * Storage keys are grouped by board and entry so a board's photos can be
 * life-cycled together (and so a bucket listing is readable by a human).
 */
export function photoKeys(boardId: string, entryId: string) {
  const stem = `boards/${boardId}/${entryId}/${randomSlug(12)}`;
  return { original: `${stem}-orig.jpg`, thumb: `${stem}-thumb.jpg` };
}

/**
 * Loads a photo the caller is allowed to touch. Board membership is the only
 * check: the board is shared, so any member may caption or delete any photo.
 * Non-members get a 404 so an id cannot be probed for existence.
 */
export async function requirePhoto(photoId: string, userId: string) {
  const photo = await db.photo.findUnique({
    where: { id: photoId },
    include: { entry: { select: { id: true, authorId: true, boardId: true } } },
  });
  if (!photo) throw notFound("That photo is gone.");

  const member = await db.boardMember.findUnique({
    where: { boardId_userId: { boardId: photo.entry.boardId, userId } },
    select: { id: true },
  });
  if (!member) throw notFound("That photo is gone.");

  return photo;
}

/** Removes every stored object behind a photo row, then the row itself. */
export async function deletePhoto(photoId: string): Promise<void> {
  const photo = await db.photo.findUnique({ where: { id: photoId } });
  if (!photo) return;

  const store = storage();
  const keys = [photo.originalKey, photo.thumbKey].filter(
    (key): key is string => Boolean(key),
  );
  // Storage failures should not strand the database row.
  await Promise.all(
    keys.map((key) =>
      store.delete(key).catch((error) => console.warn(`[photos] could not delete ${key}:`, error)),
    ),
  );

  await db.photo.delete({ where: { id: photoId } }).catch(() => undefined);
}
