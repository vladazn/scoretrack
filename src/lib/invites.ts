import { avatarUrlFor } from "./avatars";
import { db } from "./db";
import { INVITE_TTL_DAYS, appUrl } from "./config";
import { hashToken, randomToken } from "./ids";
import { badRequest, forbidden, notFound } from "./http";
import { randomAccent } from "./names";
import { looksLikeEmail, normaliseHandle, validateUsername } from "./username";
import type { InviteDto, PendingInviteDto } from "./types";

export type InviteTarget =
  | { kind: "username"; username: string; userId: string }
  | { kind: "email"; email: string };

/**
 * Invites are addressed either to an existing @handle — the Instagram-style
 * path, where the invite simply shows up on that person's boards page — or to
 * an email address, for someone who has not signed up yet.
 */
export async function resolveInviteTarget(raw: unknown): Promise<InviteTarget> {
  if (typeof raw !== "string" || !raw.trim()) {
    throw badRequest("Enter a @username or an email address.");
  }
  const value = raw.trim();

  if (looksLikeEmail(value)) {
    const email = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw badRequest("That email address looks wrong.");
    }
    // If that address already has an account, treat it as a handle invite so
    // the person sees it waiting for them instead of needing the email.
    const existing = await db.user.findUnique({
      where: { email },
      select: { id: true, username: true },
    });
    if (existing) {
      return { kind: "username", username: existing.username, userId: existing.id };
    }
    return { kind: "email", email };
  }

  const username = validateUsername(normaliseHandle(value));
  const user = await db.user.findUnique({
    where: { username },
    select: { id: true, username: true },
  });
  if (!user) throw badRequest(`Nobody here is called @${username}.`);
  return { kind: "username", username: user.username, userId: user.id };
}

export async function createInvite(args: {
  boardId: string;
  invitedById: string;
  target: InviteTarget;
}) {
  const { boardId, invitedById, target } = args;

  if (target.kind === "username") {
    if (target.userId === invitedById) {
      throw badRequest("You are already on this board.");
    }
    const alreadyMember = await db.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId: target.userId } },
      select: { id: true },
    });
    if (alreadyMember) throw badRequest(`@${target.username} is already on this board.`);

    const pending = await db.invite.findFirst({
      where: { boardId, inviteeUserId: target.userId, status: "pending" },
      select: { id: true },
    });
    if (pending) throw badRequest(`@${target.username} already has a pending invite.`);
  } else {
    const pending = await db.invite.findFirst({
      where: { boardId, email: target.email, status: "pending" },
      select: { id: true },
    });
    if (pending) throw badRequest(`${target.email} already has a pending invite.`);
  }

  const token = randomToken(24);

  return db.invite.create({
    data: {
      boardId,
      invitedById,
      token,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000),
      inviteeUserId: target.kind === "username" ? target.userId : null,
      email: target.kind === "email" ? target.email : null,
    },
  });
}

/** Adds the user to the board. Idempotent if they are already a member. */
export async function acceptInvite(token: string, userId: string) {
  const invite = await db.invite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { board: { select: { id: true, slug: true, name: true } } },
  });
  if (!invite) throw notFound("That invite does not exist.");

  const existing = await db.boardMember.findUnique({
    where: { boardId_userId: { boardId: invite.boardId, userId } },
    select: { id: true },
  });
  if (existing) {
    if (invite.status === "pending") {
      await db.invite.update({
        where: { id: invite.id },
        data: { status: "accepted", acceptedAt: new Date() },
      });
    }
    return { slug: invite.board.slug, boardId: invite.boardId, boardName: invite.board.name };
  }

  if (invite.status === "revoked") throw badRequest("That invite was withdrawn.");
  if (invite.status === "declined") throw badRequest("That invite was already declined.");
  if (invite.status === "accepted") throw badRequest("That invite has already been used.");
  if (invite.expiresAt.getTime() < Date.now()) throw badRequest("That invite has expired.");

  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw notFound("No such account.");

  // An invite addressed to a specific person can only be taken by that person.
  if (invite.inviteeUserId && invite.inviteeUserId !== userId) {
    throw forbidden("That invite was sent to someone else.");
  }
  if (invite.email && invite.email !== user.email.toLowerCase()) {
    throw forbidden("That invite was sent to a different email address.");
  }

  const siblings = await db.boardMember.findMany({
    where: { boardId: invite.boardId },
    select: { accent: true, position: true },
  });

  await db.$transaction([
    db.boardMember.create({
      data: {
        boardId: invite.boardId,
        userId,
        role: "member",
        accent: randomAccent(siblings.map((s) => s.accent)),
        position: siblings.length,
      },
    }),
    db.invite.update({
      where: { id: invite.id },
      data: { status: "accepted", acceptedAt: new Date() },
    }),
  ]);

  return { slug: invite.board.slug, boardId: invite.boardId, boardName: invite.board.name };
}

export async function declineInvite(inviteId: string, userId: string) {
  const invite = await db.invite.findUnique({ where: { id: inviteId } });
  if (!invite) throw notFound("That invite does not exist.");
  if (invite.inviteeUserId !== userId) throw forbidden("That invite was sent to someone else.");
  if (invite.status !== "pending") return { ok: true };

  await db.invite.update({ where: { id: inviteId }, data: { status: "declined" } });
  return { ok: true };
}

/** Invites waiting for this user, shown on their boards page. */
export async function pendingInvitesFor(userId: string): Promise<PendingInviteDto[]> {
  const invites = await db.invite.findMany({
    where: {
      inviteeUserId: userId,
      status: "pending",
      expiresAt: { gt: new Date() },
    },
    include: {
      board: { select: { name: true, tagline: true } },
      invitedBy: {
        select: {
          id: true,
          username: true,
          avatarEmoji: true,
          avatarColor: true,
          avatarKey: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return invites.map((invite) => ({
    id: invite.id,
    token: invite.token,
    boardName: invite.board.name,
    boardTagline: invite.board.tagline,
    invitedBy: invite.invitedBy.username,
    invitedByEmoji: invite.invitedBy.avatarEmoji,
    invitedByColor: invite.invitedBy.avatarColor,
    invitedByAvatarUrl: avatarUrlFor(invite.invitedBy),
    createdAt: invite.createdAt.toISOString(),
  }));
}

type InviteRow = {
  id: string;
  email: string | null;
  status: string;
  token: string;
  createdAt: Date;
  expiresAt: Date;
  invitee: { username: string } | null;
  invitedBy: { username: string };
};

export function serializeInvite(invite: InviteRow): InviteDto {
  return {
    id: invite.id,
    addressedTo: invite.invitee ? `@${invite.invitee.username}` : (invite.email ?? "someone"),
    kind: invite.invitee ? "username" : "email",
    status: invite.status,
    url: `${appUrl()}/invite/${invite.token}`,
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
    invitedBy: invite.invitedBy.username,
  };
}

export const INVITE_INCLUDE = {
  invitee: { select: { username: true } },
  invitedBy: { select: { username: true } },
} as const;
