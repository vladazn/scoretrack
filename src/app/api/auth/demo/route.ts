import { db } from "@/lib/db";
import { startSession, toMeDto, USER_FIELDS } from "@/lib/auth";
import { IS_DEMO } from "@/lib/config";
import { badRequest, forbidden, notFound, readJson, route, str } from "@/lib/http";
import { randomAvatar } from "@/lib/names";
import { suggestUsername } from "@/lib/suggest-username";
import { claimUsername } from "@/lib/username";

export const dynamic = "force-dynamic";

function assertDemo() {
  if (!IS_DEMO) throw forbidden("Demo sign-in is disabled on this deployment.");
}

/** Every account on this instance, so the demo can switch between them. */
export async function GET() {
  return route(async () => {
    assertDemo();
    const users = await db.user.findMany({
      select: { ...USER_FIELDS, _count: { select: { memberships: true } } },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    return {
      users: users.map(({ _count, ...user }) => ({
        ...toMeDto(user),
        boardCount: _count.memberships,
      })),
      suggestion: await suggestUsername(),
    };
  });
}

/**
 * Demo sign-in. Either picks an existing account (`userId`) or creates one
 * (`username` + optional `email`). No password, no email round-trip — this
 * route only exists when AUTH_MODE=demo.
 *
 * It also sets the session cookie so the no-JS /lite views work, but the
 * browser additionally remembers the choice in per-window sessionStorage,
 * which is what lets two windows act as two different people.
 */
export async function POST(request: Request) {
  return route(async () => {
    assertDemo();
    const body = await readJson(request);

    if (body.userId) {
      const userId = str(body.userId, "User", { required: true })!;
      const user = await db.user.findUnique({ where: { id: userId }, select: USER_FIELDS });
      if (!user) throw notFound("No such account.");
      await startSession(user.id);
      return { me: toMeDto(user) };
    }

    const username = await claimUsername(body.username ?? (await suggestUsername()));

    const rawEmail = str(body.email, "Email", { max: 320 });
    // In demo mode an address is only an identifier; nothing is ever sent.
    const email = (rawEmail ?? `${username}@demo.local`).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith("@demo.local")) {
      throw badRequest("That email address looks wrong.");
    }
    if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
      throw badRequest("An account already uses that email. Pick it from the list instead.");
    }

    const user = await db.user.create({
      data: { username, email, ...randomAvatar() },
      select: USER_FIELDS,
    });
    await startSession(user.id);
    return { me: toMeDto(user) };
  });
}
