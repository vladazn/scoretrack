import { db } from "@/lib/db";
import { IS_DEMO, MAGIC_LINK_TTL_MINUTES } from "@/lib/config";
import { hashToken, randomToken } from "@/lib/ids";
import { forbidden, normaliseEmail, readJson, route } from "@/lib/http";
import { sendMagicLink } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/**
 * Requests a sign-in link. Always answers the same way whether or not the
 * address has an account, so this cannot be used to enumerate users.
 */
export async function POST(request: Request) {
  return route(async () => {
    if (IS_DEMO) throw forbidden("This deployment uses demo sign-in.");

    const body = await readJson(request);
    const email = normaliseEmail(body.email);
    const inviteId = typeof body.inviteId === "string" ? body.inviteId : null;

    // One live link per address at a time.
    await db.magicLink.deleteMany({ where: { email, usedAt: null } });

    const token = randomToken();
    await db.magicLink.create({
      data: {
        email,
        inviteId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MINUTES * 60_000),
      },
    });

    await sendMagicLink(email, token);

    return { ok: true, sentTo: email };
  });
}
