import moodManifest from "../../public/stickers/_manifest.mood.json";
import nightoutManifest from "../../public/stickers/_manifest.nightout.json";
import screenManifest from "../../public/stickers/_manifest.screen.json";
import travelManifest from "../../public/stickers/_manifest.travel.json";

export type Sticker = {
  slug: string;
  name: string;
  keywords: string[];
};

export type StickerCategory = {
  category: string;
  label: string;
  emoji: string;
  stickers: Sticker[];
};

// Order sets the tab order in the picker.
export const STICKER_CATEGORIES: StickerCategory[] = [
  nightoutManifest,
  screenManifest,
  travelManifest,
  moodManifest,
] as StickerCategory[];

export const ALL_STICKERS: Sticker[] = STICKER_CATEGORIES.flatMap((c) => c.stickers);

const SLUGS = new Set(ALL_STICKERS.map((s) => s.slug));

export function isStickerSlug(value: unknown): value is string {
  return typeof value === "string" && SLUGS.has(value);
}

export function stickerUrl(slug: string): string {
  return `/stickers/${slug}.svg`;
}

export function findSticker(slug: string | null | undefined): Sticker | null {
  if (!slug) return null;
  return ALL_STICKERS.find((s) => s.slug === slug) ?? null;
}

export function searchStickers(query: string): Sticker[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_STICKERS;
  return ALL_STICKERS.filter(
    (s) =>
      s.slug.includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.keywords.some((k) => k.includes(q)),
  );
}
