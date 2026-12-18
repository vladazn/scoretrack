import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { readJson, route, str } from "@/lib/http";
import { deletePhoto, requirePhoto } from "@/lib/photos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Edits a photo caption. */
export async function PATCH(request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { id } = await params;
    const photo = await requirePhoto(id, me.id);
    const body = await readJson(request);

    if (body.caption !== undefined) {
      await db.photo.update({
        where: { id: photo.id },
        data: { caption: str(body.caption, "Caption", { max: 200 }) },
      });
    }

    return { ok: true };
  });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  return route(async () => {
    const me = await requireUser();
    const { id } = await params;
    const photo = await requirePhoto(id, me.id);
    await deletePhoto(photo.id);
    return { ok: true };
  });
}
