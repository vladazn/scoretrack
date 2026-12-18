// Split out from avatars.ts so client components can quote these numbers
// without dragging sharp into the browser bundle.

/**
 * Avatars render at 24–64px, so a 256px square covers a retina display with
 * room to spare. It is the only size stored: the original upload is discarded.
 */
export const AVATAR_EDGE = 256;

export const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
