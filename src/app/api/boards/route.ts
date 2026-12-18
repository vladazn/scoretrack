import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { avatarUrlFor } from "@/lib/avatars";
import { MEMBER_SELECT, scoresByMember } from "@/lib/boards";
import { randomSlug } from "@/lib/ids";
import { readJson, route, str } from "@/lib/http";
import { ACCENTS } from "@/lib/names";
import { createInvite, resolveInviteTarget } from "@/lib/invites";
import { BOARD_THEMES, type BoardSummaryDto } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Every board the caller belongs to, most recently touched first. */
export async function GET() {
  return route(async () => {
    const me = await requireUser();

    const boards = await db.board.findMany({
      where: { members: { some: { userId: me.id } } },
      include: {
        members: { select: MEMBER_SELECT, orderBy: { position: "asc" } },
        _count: { select: { entries: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const summaries: BoardSummaryDto[] = [];
    for (const board of boards) {
      const scores = await scoresByMember(board.id);
      summaries.push({
        id: board.id,
        slug: board.slug,
        name: board.name,
        tagline: board.tagline,
        theme: board.theme,
        memberCount: board.members.length,
        entryCount: board._count.entries,
        updatedAt: board.updatedAt.toISOString(),
        members: board.members.map((m) => ({
          username: m.user.username,
          avatarEmoji: m.user.avatarEmoji,
          avatarColor: m.user.avatarColor,
          avatarUrl: avatarUrlFor(m.user),
          accent: m.accent,
          score: scores.get(m.userId)?.score ?? 0,
        })),
      });
    }

    return { boards: summaries };
  });
}

export async function POST(request: Request) {
  return route(async () => {
    const me = await requireUser();
    const body = await readJson(request);

    const name = str(body.name, "Board name", { max: 80, required: true })!;
    const tagline = str(body.tagline, "Tagline", { max: 160 });
    const themeInput = str(body.theme, "Theme", { max: 20 });
    const theme = BOARD_THEMES.some((t) => t.id === themeInput) ? themeInput! : "cork";

    const board = await db.board.create({
      data: {
        name,
        tagline,
        theme,
        slug: randomSlug(),
        createdById: me.id,
        members: {
          create: { userId: me.id, role: "owner", accent: ACCENTS[0], position: 0 },
        },
      },
      select: { id: true, slug: true, name: true },
    });

    // Optional: invite the other half in the same step as creating the board.
    let inviteUrl: string | null = null;
    const inviteRaw = str(body.invite, "Invite", { max: 320 });
    if (inviteRaw) {
      const target = await resolveInviteTarget(inviteRaw);
      const invite = await createInvite({
        boardId: board.id,
        invitedById: me.id,
        target,
      });
      inviteUrl = `/invite/${invite.token}`;
    }

    return { board, inviteUrl };
  });
}
