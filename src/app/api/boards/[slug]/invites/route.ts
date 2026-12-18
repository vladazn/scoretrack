import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { requireBoardAccess } from "@/lib/boards";
import { IS_DEMO } from "@/lib/config";
import { readJson, route, str } from "@/lib/http";
import {
  createInvite,
  INVITE_INCLUDE,
  resolveInviteTarget,
  serializeInvite,
} from "@/lib/invites";
import { sendBoardInvite } from "@/lib/mailer";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardAccess(slug, me.id);

    const invites = await db.invite.findMany({
      where: { boardId: board.id },
      include: INVITE_INCLUDE,
      orderBy: { createdAt: "desc" },
    });

    return { invites: invites.map(serializeInvite) };
  });
}

/**
 * Invite someone by @username or email address. Any member can invite.
 * Username invites appear on the recipient's boards page; email invites to
 * people without an account get a link by email (printed to the log in demo
 * mode, where nothing is ever sent).
 */
export async function POST(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardAccess(slug, me.id);
    const body = await readJson(request);

    const raw = str(body.target ?? body.handle ?? body.email, "Invite", {
      max: 320,
      required: true,
    })!;
    const target = await resolveInviteTarget(raw);

    const invite = await createInvite({
      boardId: board.id,
      invitedById: me.id,
      target,
    });

    if (target.kind === "email" && !IS_DEMO) {
      await sendBoardInvite({
        email: target.email,
        token: invite.token,
        boardName: board.name,
        inviterName: `@${me.username}`,
      });
    }

    const withRelations = await db.invite.findUniqueOrThrow({
      where: { id: invite.id },
      include: INVITE_INCLUDE,
    });

    return { invite: serializeInvite(withRelations) };
  });
}
