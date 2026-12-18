// Shared DTO shapes. Imported by both server routes and client components, so
// this file must stay free of any Node-only imports.

export type MeDto = {
  id: string;
  email: string;
  username: string;
  avatarEmoji: string;
  avatarColor: string;
  /** An uploaded picture, or null when the emoji avatar is in use. */
  avatarUrl: string | null;
  /** Which ways in are set up — never the credentials themselves. */
  hasGoogle: boolean;
  hasPassword: boolean;
};

export type MemberDto = {
  id: string;
  userId: string;
  username: string;
  /** Heading shown above the column; defaults to the username. */
  columnLabel: string;
  avatarEmoji: string;
  avatarColor: string;
  avatarUrl: string | null;
  accent: string;
  role: "owner" | "member";
  position: number;
  score: number;
  entryCount: number;
  isMe: boolean;
};

export type PhotoDto = {
  id: string;
  /** Full-size, already cropped to the polaroid square at upload time. */
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  caption: string | null;
  position: number;
};

export type ReactionDto = {
  emoji: string;
  count: number;
  mine: boolean;
};

export type EntryDto = {
  id: string;
  /** Whose column the card sits in. */
  authorId: string;
  authorUsername: string;
  /** Set only when someone else filed this into that column. */
  createdByUsername: string | null;
  sticker: string | null;
  title: string | null;
  note: string | null;
  points: number;
  happenedAt: string;
  createdAt: string;
  tilt: number;
  tape: number;
  photos: PhotoDto[];
  reactions: ReactionDto[];
  canEdit: boolean;
};

export type BoardSummaryDto = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  theme: string;
  memberCount: number;
  entryCount: number;
  updatedAt: string;
  members: {
    username: string;
    avatarEmoji: string;
    avatarColor: string;
    avatarUrl: string | null;
    accent: string;
    score: number;
  }[];
};

export type BoardDto = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  theme: string;
  myRole: "owner" | "member";
  members: MemberDto[];
};

/** An invite as the board owner sees it, in board settings. */
export type InviteDto = {
  id: string;
  /** "@handle" or an email address, whichever it was addressed to. */
  addressedTo: string;
  kind: "username" | "email";
  status: string;
  url: string;
  createdAt: string;
  expiresAt: string;
  invitedBy: string;
};

/** An invite as the recipient sees it, waiting on their boards page. */
export type PendingInviteDto = {
  id: string;
  token: string;
  boardName: string;
  boardTagline: string | null;
  invitedBy: string;
  invitedByEmoji: string;
  invitedByColor: string;
  invitedByAvatarUrl: string | null;
  createdAt: string;
};

export type BoardTheme = {
  id: string;
  label: string;
};

export const BOARD_THEMES: BoardTheme[] = [
  { id: "cork", label: "Cork board" },
  { id: "paper", label: "Graph paper" },
  { id: "night", label: "Late night" },
  { id: "candy", label: "Candy shop" },
];

export const REACTION_EMOJI = ["🔥", "😂", "😭", "🏆", "🙄", "❤️"];
