import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ENTRY_INCLUDE, serializeEntry } from "@/lib/boards";
import { badRequest, notFound, readJson, route, str } from "@/lib/http";
import { deletePhoto } from "@/lib/photos";
import { isStickerSlug } from "@/lib/stickers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * The board is shared, so any member may change any card — including one in
 * the other person's column. Non-members get a 404 rather than a 403, so an
 * id cannot be probed for existence.
 */
async function requireEntryAccess(entryId: string, userId: string) {
  const entry = await db.entry.findUnique({
    where: { id: entryId },
    select: { id: true, authorId: true, boardId: true },
  });
  if (!entry) throw notFound("That entry is gone.");

  const member = await db.boardMember.findUnique({
    where: { boardId_userId: { boardId: entry.boardId, userId } },
    select: { id: true },
  });
  if (!member) throw notFound("That entry is gone.");

  return entry;
}

export async function PATCH(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { id } = await params;
    const entry = await requireEntryAccess(id, me.id);
    const body = await readJson(request);

    const data: Record<string, unknown> = {};

    // Moving a card to the other column is just another edit.
    if (body.columnUserId !== undefined) {
      const columnUserId = String(str(body.columnUserId, "Column", { max: 40 }));
      const target = await db.boardMember.findUnique({
        where: { boardId_userId: { boardId: entry.boardId, userId: columnUserId } },
        select: { id: true },
      });
      if (!target) throw badRequest("That column is not on this board.");
      data.authorId = columnUserId;
    }

    if (body.sticker !== undefined) {
      if (body.sticker === null) data.sticker = null;
      else if (isStickerSlug(body.sticker)) data.sticker = body.sticker;
      else throw badRequest("That sticker does not exist.");
    }
    if (body.title !== undefined) data.title = str(body.title, "Title", { max: 120 });
    if (body.note !== undefined) data.note = str(body.note, "Note", { max: 2000 });
    if (body.points !== undefined) {
      const parsed = Number(body.points);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 99) {
        throw badRequest("Points must be a whole number between 0 and 99.");
      }
      data.points = parsed;
    }
    if (body.happenedAt !== undefined) {
      const parsed = new Date(String(body.happenedAt));
      if (Number.isNaN(parsed.getTime())) throw badRequest("That date is not valid.");
      data.happenedAt = parsed;
    }

    if (Object.keys(data).length) {
      await db.entry.update({ where: { id: entry.id }, data });
      await db.board.update({ where: { id: entry.boardId }, data: { updatedAt: new Date() } });
    }

    const fresh = await db.entry.findUniqueOrThrow({
      where: { id: entry.id },
      include: ENTRY_INCLUDE,
    });
    return { entry: await serializeEntry(fresh, me.id) };
  });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { id } = await params;
    const entry = await requireEntryAccess(id, me.id);

    // Clear stored photo bytes before the cascade removes the rows.
    const photos = await db.photo.findMany({
      where: { entryId: entry.id },
      select: { id: true },
    });
    for (const photo of photos) await deletePhoto(photo.id);

    await db.entry.delete({ where: { id: entry.id } });
    await db.board.update({ where: { id: entry.boardId }, data: { updatedAt: new Date() } });

    return { ok: true };
  });
}
