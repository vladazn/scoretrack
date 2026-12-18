import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { badRequest, readJson, route, str } from "@/lib/http";
import { hashPassword, validatePassword, verifyPassword } from "@/lib/passwords";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Sets or changes the password on the signed-in account.
 *
 * Someone who arrived through Google or a magic link has no password yet, so
 * there is nothing to ask them for — holding a live session is the proof.
 * Once one exists, changing it requires the old one, so a borrowed session
 * cannot quietly lock the owner out.
 */
export async function PUT(request: Request) {
  return route(async () => {
    const me = await requireUser();
    const body = await readJson(request);

    const account = await db.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { passwordHash: true },
    });

    if (account.passwordHash) {
      const current = str(body.currentPassword, "Current password", { max: 200 });
      if (!current || !(await verifyPassword(current, account.passwordHash))) {
        throw badRequest("That is not your current password.");
      }
    }

    const password = validatePassword(body.password);
    await db.user.update({
      where: { id: me.id },
      data: { passwordHash: await hashPassword(password) },
    });

    return { ok: true, hasPassword: true };
  });
}

/** Removes the password. Google and magic-link sign-in still work. */
export async function DELETE(request: Request) {
  return route(async () => {
    const me = await requireUser();
    const body = await readJson(request).catch(() => ({}) as Record<string, unknown>);

    const account = await db.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { passwordHash: true },
    });
    if (!account.passwordHash) return { ok: true, hasPassword: false };

    const current = str(body.currentPassword, "Current password", { max: 200 });
    if (!current || !(await verifyPassword(current, account.passwordHash))) {
      throw badRequest("That is not your current password.");
    }

    await db.user.update({ where: { id: me.id }, data: { passwordHash: null } });
    return { ok: true, hasPassword: false };
  });
}
