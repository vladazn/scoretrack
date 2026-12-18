import { db } from "@/lib/db";
import { findOrCreateUser, startSession, toMeDto } from "@/lib/auth";
import { hashToken } from "@/lib/ids";
import { badRequest, readJson, route, str } from "@/lib/http";
import { acceptInvite } from "@/lib/invites";

export const dynamic = "force-dynamic";

/** Exchanges a magic-link token for a session. Single use. */
export async function POST(request: Request) {
  return route(async () => {
    const body = await readJson(request);
    const token = str(body.token, "Token", { max: 200, required: true })!;

    const link = await db.magicLink.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!link) throw badRequest("That sign-in link is not valid.");
    if (link.usedAt) throw badRequest("That sign-in link has already been used.");
    if (link.expiresAt.getTime() < Date.now()) throw badRequest("That sign-in link has expired.");

    await db.magicLink.update({ where: { id: link.id }, data: { usedAt: new Date() } });

    const user = await findOrCreateUser(link.email);
    await startSession(user.id);

    // Links sent from a board invite drop the recipient straight onto it.
    let boardSlug: string | null = null;
    if (link.inviteId) {
      const invite = await db.invite.findUnique({ where: { id: link.inviteId } });
      if (invite) {
        const result = await acceptInvite(invite.token, user.id).catch(() => null);
        boardSlug = result?.slug ?? null;
      }
    }

    return { me: toMeDto(user), boardSlug };
  });
}
