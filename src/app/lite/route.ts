import { getCurrentUser } from "@/lib/auth";
import { MEMBER_SELECT, scoresByMember } from "@/lib/boards";
import { IS_DEMO } from "@/lib/config";
import { db } from "@/lib/db";
import { escapeHtml, litePage } from "@/lib/lite-html";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await getCurrentUser();
  const notice = new URL(request.url).searchParams.get("sent");

  if (!me) return litePage({ title: "ScoreTrack", body: await signedOutBody(notice) });

  const boards = await db.board.findMany({
    where: { members: { some: { userId: me.id } } },
    include: { members: { select: MEMBER_SELECT, orderBy: { position: "asc" } } },
    orderBy: { updatedAt: "desc" },
  });

  const rows: string[] = [];
  for (const board of boards) {
    const scores = await scoresByMember(board.id);
    const tally = board.members
      .map((m) => `${escapeHtml(m.columnLabel ?? m.user.username)} ${scores.get(m.userId)?.score ?? 0}`)
      .join(" &middot; ");
    rows.push(
      `<li><a href="/lite/b/${escapeHtml(board.slug)}"><b>${escapeHtml(board.name)}</b></a>` +
        `<p class="when">${tally}</p></li>`,
    );
  }

  return litePage({
    title: "ScoreTrack",
    body: `
<h1>ScoreTrack</h1>
<p class="when">Signed in as @${escapeHtml(me.username)}</p>
<h2>Your boards</h2>
${rows.length ? `<ul>${rows.join("")}</ul>` : "<p>No boards yet. Make one in the full version.</p>"}
<hr>
<form method="post" action="/lite/signout"><button class="sec">Sign out</button></form>`,
  });
}

async function signedOutBody(notice: string | null): Promise<string> {
  if (!IS_DEMO) {
    return `
<h1>ScoreTrack</h1>
${notice ? `<p class="ok">Link sent to ${escapeHtml(notice)}. Open it on this phone.</p>` : ""}
<form method="post" action="/lite/magic">
<label for="email">Your email</label>
<input id="email" name="email" type="email" inputmode="email" required>
<button>Send sign-in link</button>
</form>`;
  }

  const users = await db.user.findMany({
    select: { id: true, username: true },
    orderBy: { createdAt: "asc" },
    take: 30,
  });

  const buttons = users
    .map(
      (user) => `<form method="post" action="/lite/signin">
<input type="hidden" name="userId" value="${escapeHtml(user.id)}">
<button class="sec">@${escapeHtml(user.username)}</button>
</form>`,
    )
    .join("");

  return `
<h1>ScoreTrack</h1>
<p>Demo mode. Pick who you are on this device.</p>
${buttons || "<p>No accounts yet. Make one in the full version.</p>"}`;
}
