// The one palette shared by column accents, avatars and the sticker artwork.
// Ordered so the first two members of a board get colours that clash nicely.

export const ACCENT_PALETTE = [
  "#FF6B6B", // coral
  "#4CC9F0", // sky
  "#9B5DE5", // grape
  "#06D6A0", // mint
  "#FF9F45", // tangerine
  "#FF8FCF", // bubblegum
  "#5B6CFF", // blurple
  "#FFD166", // sunshine
] as const;

export const AVATAR_EMOJI = [
  "🦝", "🍿", "🐙", "🦔", "🐧", "🦩", "🐢", "🦊", "🐨", "🦦",
  "🐸", "🦉", "🐼", "🦜", "🐳", "🦭", "🐝", "🦄", "👾", "🤖",
  "👻", "🧃", "🌮", "🍕", "🧁", "🍉", "🥨", "🪩", "🎈", "🧸",
] as const;
