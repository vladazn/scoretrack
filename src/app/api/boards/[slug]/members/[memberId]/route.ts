import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { requireBoardAccess, serializeBoard } from "@/lib/boards";
import { badRequest, forbidden, notFound, readJson, route, str } from "@/lib/http";
import { ACCENTS } from "@/lib/names";
import { deletePhoto } from "@/lib/photos";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string; memberId: string }> };

/**
 * Renames a column or recolours it. You can always restyle your own column;
 * the board owner can restyle anyone's.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug, memberId } = await params;
    const { board, me: myMembership } = await requireBoardAccess(slug, me.id);

    const target = board.members.find((m) => m.id === memberId);
    if (!target) throw notFound("No such member.");

    if (target.userId !== me.id && myMembership.role !== "owner") {
      throw forbidden("Only the board owner can restyle someone else's column.");
    }

    const body = await readJson(request);
    const data: Record<string, unknown> = {};

    if (body.columnLabel !== undefined) {
      data.columnLabel = str(body.columnLabel, "Column name", { max: 40 });
    }
    if (body.accent !== undefined) {
      const accent = str(body.accent, "Colour", { max: 9 });
      if (!accent || !ACCENTS.includes(accent)) throw badRequest("Pick a colour from the palette.");
      data.accent = accent;
    }

    if (Object.keys(data).length) {
      await db.boardMember.update({ where: { id: target.id }, data });
    }

    const { board: fresh } = await requireBoardAccess(board.id, me.id);
    return { board: await serializeBoard(fresh, me.id) };
  });
}

/** Removes a member. Owners can remove others; anyone can remove themselves. */
export async function DELETE(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug, memberId } = await params;
    const { board, me: myMembership } = await requireBoardAccess(slug, me.id);

    const target = board.members.find((m) => m.id === memberId);
    if (!target) throw notFound("No such member.");

    const leavingSelf = target.userId === me.id;
    if (!leavingSelf && myMembership.role !== "owner") {
      throw forbidden("Only the board owner can remove someone.");
    }
    if (target.role === "owner" && board.members.length > 1) {
      throw badRequest("Hand the board to someone else before the owner leaves.");
    }

    // Entries hang off the board and the user, not off the membership, so
    // they would survive and keep scoring with no column to sit in. Removing
    // someone takes their side of the board with them — including the photo
    // bytes, which nothing else would ever reclaim.
    const entries = await db.entry.findMany({
      where: { boardId: board.id, authorId: target.userId },
      select: { id: true, photos: { select: { id: true } } },
    });
    for (const entry of entries) {
      for (const photo of entry.photos) await deletePhoto(photo.id);
    }

    await db.$transaction([
      db.entry.deleteMany({ where: { boardId: board.id, authorId: target.userId } }),
      db.boardMember.delete({ where: { id: target.id } }),
      db.invite.updateMany({
        where: { boardId: board.id, inviteeUserId: target.userId, status: "accepted" },
        data: { status: "revoked" },
      }),
    ]);

    return { ok: true, left: leavingSelf, entriesRemoved: entries.length };
  });
}
