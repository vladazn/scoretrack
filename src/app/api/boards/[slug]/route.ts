import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { requireBoardAccess, requireBoardOwner, serializeBoard } from "@/lib/boards";
import { readJson, route, str } from "@/lib/http";
import { BOARD_THEMES } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardAccess(slug, me.id);
    return { board: await serializeBoard(board, me.id) };
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardOwner(slug, me.id);
    const body = await readJson(request);

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = str(body.name, "Board name", { max: 80, required: true });
    if (body.tagline !== undefined) data.tagline = str(body.tagline, "Tagline", { max: 160 });
    if (body.theme !== undefined) {
      const theme = str(body.theme, "Theme", { max: 20 });
      if (BOARD_THEMES.some((t) => t.id === theme)) data.theme = theme;
    }

    if (Object.keys(data).length) {
      await db.board.update({ where: { id: board.id }, data });
    }

    const { board: fresh } = await requireBoardAccess(board.id, me.id);
    return { board: await serializeBoard(fresh, me.id) };
  });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { slug } = await params;
    const { board } = await requireBoardOwner(slug, me.id);
    // Entries, members, invites and photo rows cascade. Photo bytes are left
    // in storage; a sweeper job can reclaim them.
    await db.board.delete({ where: { id: board.id } });
    return { ok: true };
  });
}
