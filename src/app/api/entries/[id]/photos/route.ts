import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_ENTRY } from "@/lib/config";
import { badRequest, notFound, route } from "@/lib/http";
import { processUpload } from "@/lib/images";
import { photoKeys } from "@/lib/photos";
import { storage } from "@/lib/storage";
import { ENTRY_INCLUDE, serializeEntry } from "@/lib/boards";

export const dynamic = "force-dynamic";
// Image work is CPU-bound and needs the Node runtime (sharp), not the edge.
export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

/** Attaches one or more photos to an entry. Multipart, field name "photos". */
export async function POST(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { id } = await params;

    const entry = await db.entry.findUnique({
      where: { id },
      select: { id: true, authorId: true, boardId: true, _count: { select: { photos: true } } },
    });
    if (!entry) throw notFound("That entry is gone.");
    // Any member may add photos to any card on a board they belong to.

    const member = await db.boardMember.findUnique({
      where: { boardId_userId: { boardId: entry.boardId, userId: me.id } },
      select: { id: true },
    });
    if (!member) throw notFound("That entry is gone.");

    const form = await request.formData().catch(() => null);
    if (!form) throw badRequest("Expected a multipart upload.");

    const files = form.getAll("photos").filter((f): f is File => f instanceof File);
    if (!files.length) throw badRequest("No photos in that upload.");

    const room = MAX_PHOTOS_PER_ENTRY - entry._count.photos;
    if (room <= 0) {
      throw badRequest(`An entry can hold ${MAX_PHOTOS_PER_ENTRY} photos. Delete one first.`);
    }
    if (files.length > room) {
      throw badRequest(`Only ${room} more photo${room === 1 ? "" : "s"} will fit on this entry.`);
    }

    const store = storage();
    let position = entry._count.photos;

    for (const file of files) {
      if (file.size > MAX_PHOTO_BYTES) {
        throw badRequest(
          `"${file.name}" is ${(file.size / 1_048_576).toFixed(1)}MB; the limit is ${
            MAX_PHOTO_BYTES / 1_048_576
          }MB.`,
        );
      }

      const processed = await processUpload(Buffer.from(await file.arrayBuffer()));
      const keys = photoKeys(entry.boardId, entry.id);

      await Promise.all([
        store.put(keys.original, processed.full, processed.contentType),
        store.put(keys.thumb, processed.thumb, processed.contentType),
      ]);

      await db.photo.create({
        data: {
          entryId: entry.id,
          originalKey: keys.original,
          thumbKey: keys.thumb,
          contentType: processed.contentType,
          width: processed.width,
          height: processed.height,
          bytes: processed.full.byteLength,
          position: position++,
        },
      });
    }

    const fresh = await db.entry.findUniqueOrThrow({
      where: { id: entry.id },
      include: ENTRY_INCLUDE,
    });
    return { entry: await serializeEntry(fresh, me.id) };
  });
}
