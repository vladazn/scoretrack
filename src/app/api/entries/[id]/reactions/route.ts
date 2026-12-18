import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ENTRY_INCLUDE, serializeEntry } from "@/lib/boards";
import { badRequest, notFound, readJson, route } from "@/lib/http";
import { REACTION_EMOJI } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Toggles one of the fixed reaction emoji on an entry. Any board member may. */
export async function POST(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { id } = await params;
    const body = await readJson(request);

    const emoji = typeof body.emoji === "string" ? body.emoji : "";
    if (!REACTION_EMOJI.includes(emoji)) throw badRequest("That reaction is not on the menu.");

    const entry = await db.entry.findUnique({
      where: { id },
      select: { id: true, boardId: true },
    });
    if (!entry) throw notFound("That entry is gone.");

    const member = await db.boardMember.findUnique({
      where: { boardId_userId: { boardId: entry.boardId, userId: me.id } },
      select: { id: true },
    });
    if (!member) throw notFound("That entry is gone.");

    const existing = await db.reaction.findUnique({
      where: { entryId_userId_emoji: { entryId: entry.id, userId: me.id, emoji } },
      select: { id: true },
    });

    if (existing) {
      await db.reaction.delete({ where: { id: existing.id } });
    } else {
      await db.reaction.create({ data: { entryId: entry.id, userId: me.id, emoji } });
    }

    const fresh = await db.entry.findUniqueOrThrow({
      where: { id: entry.id },
      include: ENTRY_INCLUDE,
    });
    return { entry: await serializeEntry(fresh, me.id) };
  });
}
