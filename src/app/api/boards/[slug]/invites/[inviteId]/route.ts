import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { requireBoardAccess } from "@/lib/boards";
import { badRequest, forbidden, notFound, route } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string; inviteId: string }> };

/** Withdraws a pending invite. The sender or the board owner may. */
export async function DELETE(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug, inviteId } = await params;
    const { board, me: myMembership } = await requireBoardAccess(slug, me.id);

    const invite = await db.invite.findUnique({ where: { id: inviteId } });
    if (!invite || invite.boardId !== board.id) throw notFound("No such invite.");

    if (invite.invitedById !== me.id && myMembership.role !== "owner") {
      throw forbidden("Only the sender or the board owner can withdraw an invite.");
    }
    if (invite.status === "accepted") {
      throw badRequest("That invite was already accepted. Remove the member instead.");
    }

    await db.invite.update({ where: { id: invite.id }, data: { status: "revoked" } });
    return { ok: true };
  });
}
