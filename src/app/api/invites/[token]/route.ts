import { db } from "@/lib/db";
import { getCurrentUser, requireUser, toMeDto } from "@/lib/auth";
import { avatarUrlFor } from "@/lib/avatars";
import { hashToken } from "@/lib/ids";
import { notFound, route } from "@/lib/http";
import { acceptInvite, declineInvite } from "@/lib/invites";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

/**
 * What an invite link leads to, readable before signing in so the landing page
 * can say who invited you and to what. Deliberately minimal: board name,
 * inviter handle, and whether it is still good.
 */
export async function GET(_request: Request, { params }: Ctx) {
  return route(async () => {
    const { token } = await params;
    const invite = await db.invite.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        board: { select: { name: true, tagline: true, slug: true } },
        invitedBy: {
          select: {
            id: true,
            username: true,
            avatarEmoji: true,
            avatarColor: true,
            avatarKey: true,
          },
        },
        invitee: { select: { username: true } },
      },
    });
    if (!invite) throw notFound("That invite link is not valid.");

    const me = await getCurrentUser();
    const alreadyMember = me
      ? Boolean(
          await db.boardMember.findUnique({
            where: { boardId_userId: { boardId: invite.boardId, userId: me.id } },
            select: { id: true },
          }),
        )
      : false;

    return {
      invite: {
        boardName: invite.board.name,
        boardTagline: invite.board.tagline,
        boardSlug: alreadyMember ? invite.board.slug : null,
        invitedBy: invite.invitedBy.username,
        invitedByEmoji: invite.invitedBy.avatarEmoji,
        invitedByColor: invite.invitedBy.avatarColor,
        invitedByAvatarUrl: avatarUrlFor(invite.invitedBy),
        addressedTo: invite.invitee ? `@${invite.invitee.username}` : invite.email,
        status: invite.status,
        expired: invite.expiresAt.getTime() < Date.now(),
        alreadyMember,
      },
      me: me ? toMeDto(me) : null,
    };
  });
}

export async function POST(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { token } = await params;
    const result = await acceptInvite(token, me.id);
    return { boardSlug: result.slug, boardName: result.boardName };
  });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { token } = await params;
    const invite = await db.invite.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { id: true },
    });
    if (!invite) throw notFound("That invite link is not valid.");
    return declineInvite(invite.id, me.id);
  });
}
