import { getCurrentUser } from "@/lib/auth";
import { requireBoardAccess } from "@/lib/boards";
import { db } from "@/lib/db";
import { seeOther } from "@/lib/lite-html";
import { isStickerSlug } from "@/lib/stickers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

/** The no-JS twin of POST /api/boards/[slug]/entries. */
export async function POST(request: Request, { params }: Ctx) {
  const me = await getCurrentUser();
  const { slug } = await params;
  if (!me) return seeOther("/lite", request);

  const access = await requireBoardAccess(slug, me.id).catch(() => null);
  if (!access) return seeOther("/lite", request);

  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim().slice(0, 120);
  const note = String(form.get("note") ?? "").trim().slice(0, 2000);
  const stickerRaw = String(form.get("sticker") ?? "");
  const sticker = isStickerSlug(stickerRaw) ? stickerRaw : null;

  const parsedPoints = Number(form.get("points") ?? 1);
  const points = Number.isInteger(parsedPoints) && parsedPoints >= 0 && parsedPoints <= 99
    ? parsedPoints
    : 1;

  if (!title && !note && !sticker) {
    return seeOther(
      `/lite/b/${slug}?err=${encodeURIComponent("Add a title, a note or a sticker.")}`,
      request,
    );
  }

  await db.entry.create({
    data: {
      boardId: access.board.id,
      authorId: me.id,
      sticker,
      title: title || null,
      note: note || null,
      points,
      tilt: Math.round((Math.random() * 5 - 2.5) * 100) / 100,
      tape: Math.floor(Math.random() * 5),
    },
  });

  await db.board.update({ where: { id: access.board.id }, data: { updatedAt: new Date() } });

  return seeOther(`/lite/b/${slug}`, request);
}
