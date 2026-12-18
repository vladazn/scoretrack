"use client";

import { Avatar, cx } from "@/components/ui";
import type { MemberDto } from "@/lib/types";

export function Scoreboard({
  members,
  focus,
  onFocus,
}: {
  members: MemberDto[];
  /** userId of the column shown alone on narrow screens, or "all". */
  focus: string;
  onFocus: (value: string) => void;
}) {
  const leader = members.reduce((best, member) => Math.max(best, member.score), 0);
  const tied = leader > 0 && members.filter((m) => m.score === leader).length > 1;

  return (
    <div className="px-1.5 pb-1 pt-2 sm:px-3">
      <div
        className="flex items-stretch gap-1 rounded-2xl bg-white/85 p-1.5 shadow-[var(--shadow-card)] backdrop-blur-sm sm:gap-2 sm:p-2"
        role="group"
        aria-label="Score"
      >
        {members.map((member, index) => {
          const isLeader = leader > 0 && member.score === leader && !tied;
          const selected = focus === member.userId;

          return (
            <div key={member.id} className="flex min-w-0 flex-1 items-stretch">
              {index > 0 ? (
                <span aria-hidden className="score-divider mr-1 w-0.5 shrink-0 sm:mr-2" />
              ) : null}

              <button
                type="button"
                onClick={() => onFocus(selected ? "all" : member.userId)}
                aria-pressed={selected}
                title={
                  selected ? "Show both columns" : `Show only ${member.columnLabel}`
                }
                className={cx(
                  "press flex min-w-0 flex-1 items-center gap-1.5 rounded-xl px-1.5 py-1 text-left sm:gap-2.5 sm:px-2",
                  selected ? "bg-ink/8 ring-2 ring-ink/20" : "hover:bg-ink/5",
                )}
              >
                <span className="relative shrink-0">
                  <Avatar
                    emoji={member.avatarEmoji}
                    color={member.avatarColor}
                    src={member.avatarUrl}
                    size={34}
                  />
                  {isLeader ? (
                    <span
                      aria-label="Leading"
                      className="absolute -right-1.5 -top-2.5 rotate-12 text-sm"
                    >
                      👑
                    </span>
                  ) : null}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[13px] font-bold leading-tight text-ink sm:text-sm">
                    {member.columnLabel}
                  </span>
                  <span className="block truncate text-[10px] font-semibold uppercase tracking-wide text-ink/40">
                    {member.entryCount} {member.entryCount === 1 ? "entry" : "entries"}
                    {member.isMe ? " · you" : ""}
                  </span>
                </span>

                <span
                  className="shrink-0 font-display text-3xl font-bold leading-none tabular-nums sm:text-4xl"
                  style={{ color: member.accent }}
                >
                  {member.score}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {tied ? (
        <p className="mt-1 text-center font-hand text-lg" style={{ color: "var(--board-fg-soft)" }}>
          Dead level. Somebody do something.
        </p>
      ) : null}
    </div>
  );
}
