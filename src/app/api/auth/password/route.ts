import { db } from "@/lib/db";
import { startSession, toMeDto, USER_FIELDS } from "@/lib/auth";
import { badRequest, normaliseEmail, readJson, route, str } from "@/lib/http";
import { clearThrottle, throttleKeyedOn, verifyPassword } from "@/lib/passwords";
import { looksLikeEmail, normaliseHandle } from "@/lib/username";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Signs in with a password, by email address or @username. */
export async function POST(request: Request) {
  return route(async () => {
    const body = await readJson(request);
    const identifier = str(body.identifier, "Email or username", { max: 200, required: true })!;
    const password = str(body.password, "Password", { max: 200, required: true })!;

    const key = identifier.trim().toLowerCase();
    throttleKeyedOn(key);

    const account = looksLikeEmail(key)
      ? await db.user.findUnique({ where: { email: normaliseEmail(key) } })
      : await db.user.findUnique({ where: { username: normaliseHandle(key) } });

    // One message for every failure. Saying "no such account" would turn this
    // endpoint into a way of finding out who has one.
    const wrong = badRequest("That email or password is not right.");

    if (!account?.passwordHash) {
      // Still spend roughly the time a real check costs, so the response time
      // does not reveal whether the account exists or has a password set.
      await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");
      throw wrong;
    }
    if (!(await verifyPassword(password, account.passwordHash))) throw wrong;

    clearThrottle(key);
    await startSession(account.id);

    const me = await db.user.findUniqueOrThrow({
      where: { id: account.id },
      select: USER_FIELDS,
    });
    return { me: toMeDto(me) };
  });
}
