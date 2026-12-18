import { getCurrentUser } from "@/lib/auth";
import { requireBoardAccess, scoresByMember } from "@/lib/boards";
import { db } from "@/lib/db";
import { friendlyDate } from "@/lib/dates";
import { escapeHtml, litePage, seeOther } from "@/lib/lite-html";
import { STICKER_CATEGORIES, findSticker } from "@/lib/stickers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const me = await getCurrentUser();
  if (!me) return seeOther("/lite", request);

  const { slug } = await params;
  const access = await requireBoardAccess(slug, me.id).catch(() => null);
  if (!access) {
    return litePage({
      title: "ScoreTrack",
      body: `<h1>Not found</h1><p>That board is not here.</p><p><a href="/lite">Back</a></p>`,
    });
  }

  const { board } = access;
  const scores = await scoresByMember(board.id);
  const error = new URL(request.url).searchParams.get("err");

  const tally = board.members
    .map(
      (member) =>
        `<span><b>${scores.get(member.userId)?.score ?? 0}</b>` +
        `<span class="nm">${escapeHtml(member.columnLabel ?? member.user.username)}</span></span>`,
    )
    .join("");

  const entries = await db.entry.findMany({
    where: { boardId: board.id },
    include: {
      author: { select: { id: true, username: true } },
      _count: { select: { photos: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 40,
  });

  const labelFor = new Map(
    board.members.map((m) => [m.userId, m.columnLabel ?? `@${m.user.username}`]),
  );

  const list = entries
    .map((entry) => {
      const sticker = findSticker(entry.sticker);
      // Photos are counted but not rendered: a feature phone should not be
      // asked to download them. The full version shows the polaroid stack.
      const photoCount = entry._count.photos;
      return `<li>
<span class="who">${escapeHtml(labelFor.get(entry.authorId) ?? `@${entry.author.username}`)}</span>
${entry.points !== 1 ? `<span class="pts">+${entry.points}</span>` : ""}
<span class="when"> &middot; ${escapeHtml(friendlyDate(entry.happenedAt.toISOString()))}</span>
${entry.title ? `<p class="ttl">${escapeHtml(entry.title)}</p>` : ""}
${sticker ? `<p class="when">[${escapeHtml(sticker.name)}]</p>` : ""}
${entry.note ? `<p class="note">${escapeHtml(entry.note)}</p>` : ""}
${photoCount ? `<p class="when">${photoCount} photo(s)</p>` : ""}
</li>`;
    })
    .join("");

  const options = STICKER_CATEGORIES.map(
    (category) =>
      `<optgroup label="${escapeHtml(category.label)}">` +
      category.stickers
        .map((s) => `<option value="${escapeHtml(s.slug)}">${escapeHtml(s.name)}</option>`)
        .join("") +
      `</optgroup>`,
  ).join("");

  return litePage({
    title: board.name,
    body: `
<h1>${escapeHtml(board.name)}</h1>
<div class="bar">${tally}</div>
${error ? `<p class="err">${escapeHtml(error)}</p>` : ""}

<h2>Add to your column</h2>
<form method="post" action="/lite/b/${escapeHtml(board.slug)}/add">
<label for="title">Title</label>
<input id="title" name="title" maxlength="120">
<label for="sticker">Sticker</label>
<select id="sticker" name="sticker"><option value="">None</option>${options}</select>
<label for="note">Note</label>
<textarea id="note" name="note" rows="3" maxlength="2000"></textarea>
<label for="points">Points</label>
<input id="points" name="points" type="number" value="1" min="0" max="99">
<button>Add entry</button>
</form>

<h2>Latest (newest first)</h2>
${list ? `<ul>${list}</ul>` : "<p>Nothing yet.</p>"}
<hr>
<p><a href="/lite">All boards</a></p>`,
  });
}
