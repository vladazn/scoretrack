import { IS_DEMO, MAGIC_LINK_TTL_MINUTES } from "@/lib/config";
import { db } from "@/lib/db";
import { hashToken, randomToken } from "@/lib/ids";
import { litePage, seeOther } from "@/lib/lite-html";
import { sendMagicLink } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/** The no-JS twin of POST /api/auth/magic. */
export async function POST(request: Request) {
  if (IS_DEMO) return seeOther("/lite", request);

  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return litePage({
      title: "ScoreTrack",
      body: `<h1>ScoreTrack</h1>
<p class="err">That email address looks wrong.</p>
<p><a href="/lite">Try again</a></p>`,
    });
  }

  await db.magicLink.deleteMany({ where: { email, usedAt: null } });

  const token = randomToken();
  await db.magicLink.create({
    data: {
      email,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MINUTES * 60_000),
    },
  });
  await sendMagicLink(email, token);

  return seeOther(`/lite?sent=${encodeURIComponent(email)}`, request);
}
