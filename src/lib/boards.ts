import { avatarUrlFor } from "./avatars";
import { db } from "./db";
import { forbidden, notFound } from "./http";
import { storage } from "./storage";
import type { BoardDto, EntryDto, MemberDto, PhotoDto } from "./types";

type MemberRow = {
  id: string;
  userId: string;
  role: string;
  columnLabel: string | null;
  accent: string;
  position: number;
  user: { id: string; username: string; avatarEmoji: string; avatarColor: string; avatarKey: string | null };
};

export const MEMBER_SELECT = {
  id: true,
  userId: true,
  role: true,
  columnLabel: true,
  accent: true,
  position: true,
  user: {
    select: {
      id: true,
      username: true,
      avatarEmoji: true,
      avatarColor: true,
      avatarKey: true,
    },
  },
} as const;

/**
 * Loads a board the caller is a member of. Non-members get a 404 rather than a
 * 403, so board slugs cannot be probed for existence.
 */
export async function requireBoardAccess(slugOrId: string, userId: string) {
  const board = await db.board.findFirst({
    where: { OR: [{ slug: slugOrId }, { id: slugOrId }] },
    include: { members: { select: MEMBER_SELECT, orderBy: { position: "asc" } } },
  });
  if (!board) throw notFound("That board does not exist.");

  const me = board.members.find((m) => m.userId === userId);
  if (!me) throw notFound("That board does not exist.");

  return { board, me };
}

export async function requireBoardOwner(slugOrId: string, userId: string) {
  const access = await requireBoardAccess(slugOrId, userId);
  if (access.me.role !== "owner") {
    throw forbidden("Only the board owner can do that.");
  }
  return access;
}

/** Points per member, summed from their entries. */
export async function scoresByMember(boardId: string): Promise<Map<string, { score: number; count: number }>> {
  const rows = await db.entry.groupBy({
    by: ["authorId"],
    where: { boardId },
    _sum: { points: true },
    _count: { _all: true },
  });

  const map = new Map<string, { score: number; count: number }>();
  for (const row of rows) {
    map.set(row.authorId, { score: row._sum.points ?? 0, count: row._count._all });
  }
  return map;
}

export function serializeMember(
  member: MemberRow,
  meId: string,
  scores: Map<string, { score: number; count: number }>,
): MemberDto {
  const tally = scores.get(member.userId);
  return {
    id: member.id,
    userId: member.userId,
    username: member.user.username,
    columnLabel: member.columnLabel ?? `@${member.user.username}`,
    avatarEmoji: member.user.avatarEmoji,
    avatarColor: member.user.avatarColor,
    avatarUrl: avatarUrlFor(member.user),
    accent: member.accent,
    role: member.role === "owner" ? "owner" : "member",
    position: member.position,
    score: tally?.score ?? 0,
    entryCount: tally?.count ?? 0,
    isMe: member.userId === meId,
  };
}

export async function serializeBoard(
  board: {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    theme: string;
    members: MemberRow[];
  },
  meId: string,
): Promise<BoardDto> {
  const scores = await scoresByMember(board.id);
  const members = board.members.map((m) => serializeMember(m, meId, scores));
  const myRole = members.find((m) => m.isMe)?.role ?? "member";

  return {
    id: board.id,
    slug: board.slug,
    name: board.name,
    tagline: board.tagline,
    theme: board.theme,
    myRole,
    members,
  };
}

type PhotoRow = {
  id: string;
  originalKey: string;
  thumbKey: string | null;
  width: number;
  height: number;
  caption: string | null;
  position: number;
};

/**
 * Resolves the three URLs a photo needs. With Cloud Storage these are signed
 * URLs the browser fetches directly; on local disk (and whenever signing is
 * unavailable) they fall back to the authenticated proxy route.
 */
async function serializePhoto(photo: PhotoRow): Promise<PhotoDto> {
  const store = storage();
  const thumbKey = photo.thumbKey ?? photo.originalKey;

  const [signedFull, signedThumb] = await Promise.all([
    store.signedUrl(photo.originalKey),
    store.signedUrl(thumbKey),
  ]);

  return {
    id: photo.id,
    url: signedFull ?? `/api/photos/${photo.id}/raw`,
    thumbUrl: signedThumb ?? `/api/photos/${photo.id}/raw?v=thumb`,
    width: photo.width,
    height: photo.height,
    caption: photo.caption,
    position: photo.position,
  };
}

export const ENTRY_INCLUDE = {
  author: { select: { username: true } },
  createdBy: { select: { username: true } },
  photos: { orderBy: { position: "asc" } },
  reactions: { select: { emoji: true, userId: true } },
} as const;

type EntryRow = {
  id: string;
  authorId: string;
  sticker: string | null;
  title: string | null;
  note: string | null;
  points: number;
  happenedAt: Date;
  createdAt: Date;
  tilt: number;
  tape: number;
  author: { username: string };
  createdById: string | null;
  createdBy: { username: string } | null;
  photos: PhotoRow[];
  reactions: { emoji: string; userId: string }[];
};

export async function serializeEntry(entry: EntryRow, meId: string): Promise<EntryDto> {
  const photos = await Promise.all(entry.photos.map(serializePhoto));

  const grouped = new Map<string, { count: number; mine: boolean }>();
  for (const reaction of entry.reactions) {
    const current = grouped.get(reaction.emoji) ?? { count: 0, mine: false };
    current.count += 1;
    if (reaction.userId === meId) current.mine = true;
    grouped.set(reaction.emoji, current);
  }

  return {
    id: entry.id,
    authorId: entry.authorId,
    authorUsername: entry.author.username,
    // Only worth showing when somebody filed a card into the other column.
    createdByUsername:
      entry.createdById && entry.createdById !== entry.authorId
        ? (entry.createdBy?.username ?? null)
        : null,
    sticker: entry.sticker,
    title: entry.title,
    note: entry.note,
    points: entry.points,
    happenedAt: entry.happenedAt.toISOString(),
    createdAt: entry.createdAt.toISOString(),
    tilt: entry.tilt,
    tape: entry.tape,
    photos,
    reactions: [...grouped.entries()].map(([emoji, v]) => ({ emoji, ...v })),
    // The board is shared: anyone who can see an entry can edit it. Entries
    // are only ever serialized for members, so this is always true.
    canEdit: true,
  };
}

export function serializeEntries(entries: EntryRow[], meId: string): Promise<EntryDto[]> {
  return Promise.all(entries.map((entry) => serializeEntry(entry, meId)));
}
