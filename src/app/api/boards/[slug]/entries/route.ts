import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ENTRY_INCLUDE, requireBoardAccess, serializeEntries } from "@/lib/boards";
import { badRequest, readJson, route, str } from "@/lib/http";
import { isStickerSlug } from "@/lib/stickers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

const PAGE_SIZE = 40;

/** Newest first, cursor-paged on entry id. */
export async function GET(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardAccess(slug, me.id);

    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");

    const rows = await db.entry.findMany({
      where: { boardId: board.id },
      include: ENTRY_INCLUDE,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > PAGE_SIZE;
    const page = hasMore ? rows.slice(0, PAGE_SIZE) : rows;

    return {
      entries: await serializeEntries(page, me.id),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  });
}

/**
 * Adds an entry. `columnUserId` picks which column it lands in and defaults
 * to the caller's own; any member can file a card into any column, so either
 * of you can record a point for the other.
 */
export async function POST(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardAccess(slug, me.id);
    const body = await readJson(request);

    const columnUserId = str(body.columnUserId, "Column", { max: 40 }) ?? me.id;
    if (!board.members.some((member) => member.userId === columnUserId)) {
      throw badRequest("That column is not on this board.");
    }

    const sticker = body.sticker === null || body.sticker === undefined ? null : body.sticker;
    if (sticker !== null && !isStickerSlug(sticker)) {
      throw badRequest("That sticker does not exist.");
    }

    const title = str(body.title, "Title", { max: 120 });
    const note = str(body.note, "Note", { max: 2000 });

    let points = 1;
    if (body.points !== undefined && body.points !== null) {
      const parsed = Number(body.points);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 99) {
        throw badRequest("Points must be a whole number between 0 and 99.");
      }
      points = parsed;
    }

    let happenedAt = new Date();
    if (body.happenedAt) {
      const parsed = new Date(String(body.happenedAt));
      if (Number.isNaN(parsed.getTime())) throw badRequest("That date is not valid.");
      happenedAt = parsed;
    }

    if (!sticker && !title && !note) {
      throw badRequest("Add a sticker, a title or a note — something to remember it by.");
    }

    const entry = await db.entry.create({
      data: {
        boardId: board.id,
        authorId: columnUserId,
        createdById: me.id,
        sticker,
        title,
        note,
        points,
        happenedAt,
        // Cosmetic, fixed at creation so cards do not jitter between renders.
        tilt: Math.round((Math.random() * 5 - 2.5) * 100) / 100,
        tape: Math.floor(Math.random() * 5),
      },
      include: ENTRY_INCLUDE,
    });

    await db.board.update({ where: { id: board.id }, data: { updatedAt: new Date() } });

    const [serialized] = await serializeEntries([entry], me.id);
    return { entry: serialized };
  });
}
