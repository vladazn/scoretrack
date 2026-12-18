"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/modal";
import { Sticker, cx, inputClass } from "@/components/ui";
import { STICKER_CATEGORIES, searchStickers } from "@/lib/stickers";

export function StickerPickerModal({
  value,
  onPick,
  onClose,
}: {
  value: string | null;
  onPick: (slug: string | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(STICKER_CATEGORIES[0]?.category ?? "");

  const results = useMemo(() => {
    if (query.trim()) return searchStickers(query);
    return STICKER_CATEGORIES.find((c) => c.category === category)?.stickers ?? [];
  }, [query, category]);

  return (
    <Modal title="Pick a sticker" onClose={onClose} size="md">
      <div className="space-y-3">
        <input
          data-autofocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search: beer, plane, book…"
          className={inputClass}
          type="search"
        />

        {!query.trim() ? (
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {STICKER_CATEGORIES.map((option) => (
              <button
                key={option.category}
                type="button"
                onClick={() => setCategory(option.category)}
                aria-pressed={category === option.category}
                className={cx(
                  "press shrink-0 rounded-full px-3 py-1.5 font-display text-sm font-semibold whitespace-nowrap",
                  category === option.category
                    ? "bg-ink text-cream"
                    : "bg-white text-ink/70 ring-1 ring-ink/10",
                )}
              >
                <span aria-hidden className="mr-1">{option.emoji}</span>
                {option.label}
              </button>
            ))}
          </div>
        ) : null}

        {results.length === 0 ? (
          <p className="py-10 text-center text-ink/50">No sticker matches “{query}”.</p>
        ) : (
          <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {value ? (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onPick(null);
                    onClose();
                  }}
                  className="press grid aspect-square w-full place-items-center rounded-2xl bg-white text-xs font-semibold text-ink/50 ring-2 ring-ink/10 hover:ring-coral hover:text-coral"
                >
                  No<br />sticker
                </button>
              </li>
            ) : null}
            {results.map((sticker) => (
              <li key={sticker.slug}>
                <button
                  type="button"
                  title={sticker.name}
                  aria-label={sticker.name}
                  aria-pressed={value === sticker.slug}
                  onClick={() => {
                    onPick(sticker.slug);
                    onClose();
                  }}
                  className={cx(
                    "press grid aspect-square w-full place-items-center rounded-2xl bg-white p-1 ring-2 transition-transform hover:scale-105",
                    value === sticker.slug ? "ring-blurple" : "ring-ink/10",
                  )}
                >
                  <Sticker slug={sticker.slug} size={48} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
