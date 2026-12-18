import { startSession } from "@/lib/auth";
import { IS_DEMO } from "@/lib/config";
import { db } from "@/lib/db";
import { seeOther } from "@/lib/lite-html";

export const dynamic = "force-dynamic";

/** Demo-only: pick an account on this device. Sets the session cookie. */
export async function POST(request: Request) {
  if (!IS_DEMO) return seeOther("/lite", request);

  const form = await request.formData();
  const userId = String(form.get("userId") ?? "");

  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (user) await startSession(user.id);

  return seeOther("/lite", request);
}
