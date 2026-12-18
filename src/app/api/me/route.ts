import { db } from "@/lib/db";
import { requireUser, toMeDto, USER_FIELDS } from "@/lib/auth";
import { badRequest, readJson, route } from "@/lib/http";
import { ACCENTS } from "@/lib/names";
import { claimUsername } from "@/lib/username";

export const dynamic = "force-dynamic";

/** Change your handle or your avatar. Nothing else to change — that's the lot. */
export async function PATCH(request: Request) {
  return route(async () => {
    const me = await requireUser();
    const body = await readJson(request);

    const data: Record<string, unknown> = {};

    if (body.username !== undefined) {
      data.username = await claimUsername(body.username, me.id);
    }
    if (body.avatarEmoji !== undefined) {
      const emoji = String(body.avatarEmoji ?? "").trim();
      // One or two code points, no text. Keeps the avatar a glyph, not a label.
      if (!emoji || [...emoji].length > 3) throw badRequest("Pick a single emoji.");
      data.avatarEmoji = emoji;
    }
    if (body.avatarColor !== undefined) {
      const color = String(body.avatarColor ?? "");
      if (!ACCENTS.includes(color)) throw badRequest("Pick a colour from the palette.");
      data.avatarColor = color;
    }

    if (!Object.keys(data).length) return { me: toMeDto(me) };

    const updated = await db.user.update({
      where: { id: me.id },
      data,
      select: USER_FIELDS,
    });
    return { me: toMeDto(updated) };
  });
}
