/**
 * Demo data: two accounts, one board, a run of entries, and a few synthetic
 * photos so the polaroid stack has something in it.
 *
 * Safe to re-run — it clears the boards it created and rebuilds them, leaving
 * any accounts you made yourself alone.
 */

// Node 24 can read .env without a dependency; the Prisma CLI does it for us
// when invoked as `prisma db seed`, but not for a bare `tsx prisma/seed.ts`.
try {
  process.loadEnvFile?.(".env");
} catch {
  /* no .env file; rely on the ambient environment */
}

import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { randomSlug } from "../src/lib/ids";
import { LocalDiskStorage } from "../src/lib/storage/local";

const db = new PrismaClient();
const storage = new LocalDiskStorage();

const BOARD_NAME = "Movie Night Reckoning";

type SeedEntry = {
  who: "her" | "him";
  sticker: string;
  title: string;
  note?: string;
  daysAgo: number;
  points?: number;
  photos?: number;
};

const SCRIPT: SeedEntry[] = [
  {
    who: "her",
    sticker: "film-clapper",
    title: "Love Actually. Again.",
    note: "Third December running. I am told it is a tradition now.",
    daysAgo: 1,
    photos: 2,
  },
  {
    who: "him",
    sticker: "beer-mug",
    title: "Paid up at The Crown",
    note: "Two pints and a packet of scampi fries. Debt settled, allegedly.",
    daysAgo: 1,
  },
  {
    who: "her",
    sticker: "popcorn-bucket",
    title: "Picked the documentary about sourdough",
    note: "Ninety minutes of flour. I fell asleep at minute twelve.",
    daysAgo: 4,
  },
  {
    who: "him",
    sticker: "airplane",
    title: "Booked Lisbon",
    note: "Counts for something. I have decided it counts for two.",
    daysAgo: 6,
    points: 2,
    photos: 3,
  },
  {
    who: "her",
    sticker: "open-book",
    title: "Finished her book club pick first",
    note: "Gloating was involved.",
    daysAgo: 9,
  },
  {
    who: "him",
    sticker: "cocktail",
    title: "Negronis at the new place",
    daysAgo: 11,
  },
  {
    who: "her",
    sticker: "retro-tv",
    title: "Chose the six-part Scandinavian murder thing",
    note: "Subtitles. On a Tuesday.",
    daysAgo: 15,
  },
  {
    who: "him",
    sticker: "taco",
    title: "Taco truck reconciliation dinner",
    note: "Peace was restored over al pastor.",
    daysAgo: 16,
    photos: 1,
  },
  {
    who: "her",
    sticker: "theatre-masks",
    title: "Dragged me to the matinee",
    daysAgo: 22,
  },
];

/** A plausible-looking photo without needing any real files on disk. */
async function syntheticPhoto(seed: number): Promise<Buffer> {
  const palettes = [
    ["#FF9F45", "#FF6B6B", "#FFD166"],
    ["#4CC9F0", "#5B6CFF", "#9B5DE5"],
    ["#06D6A0", "#4F9D69", "#FFD166"],
    ["#FF8FCF", "#9B5DE5", "#FFF8E7"],
  ];
  const [a, b, c] = palettes[seed % palettes.length];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${a}"/>
        <stop offset="100%" stop-color="${b}"/>
      </linearGradient>
    </defs>
    <rect width="900" height="900" fill="url(#g)"/>
    <circle cx="${220 + seed * 90}" cy="${300 + seed * 40}" r="170" fill="${c}" opacity="0.65"/>
    <circle cx="${640 - seed * 50}" cy="${610 - seed * 30}" r="230" fill="${a}" opacity="0.45"/>
    <rect x="${120 + seed * 30}" y="${640}" width="660" height="120" rx="60" fill="#1F2430" opacity="0.18"/>
  </svg>`;

  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}

async function main() {
  const her = await db.user.upsert({
    where: { email: "her@demo.local" },
    update: {},
    create: {
      email: "her@demo.local",
      username: "velvet_pigeon",
      avatarEmoji: "🦩",
      avatarColor: "#FF8FCF",
    },
  });

  const him = await db.user.upsert({
    where: { email: "him@demo.local" },
    update: {},
    create: {
      email: "him@demo.local",
      username: "midnight_pretzel",
      avatarEmoji: "🦝",
      avatarColor: "#4CC9F0",
    },
  });

  // Rebuild the demo board from scratch so re-seeding is idempotent.
  await db.board.deleteMany({ where: { name: BOARD_NAME, createdById: him.id } });

  const board = await db.board.create({
    data: {
      name: BOARD_NAME,
      tagline: "She picks. We drink. The ledger remembers.",
      theme: "cork",
      slug: randomSlug(),
      createdById: him.id,
      members: {
        create: [
          {
            userId: him.id,
            role: "owner",
            accent: "#4CC9F0",
            position: 0,
            columnLabel: "His side",
          },
          {
            userId: her.id,
            role: "member",
            accent: "#FF8FCF",
            position: 1,
            columnLabel: "Her side",
          },
        ],
      },
    },
  });

  let photoSeed = 0;

  // Oldest first, so the newest ends up on top of the column.
  for (const item of [...SCRIPT].reverse()) {
    const happenedAt = new Date(Date.now() - item.daysAgo * 86_400_000);
    const entry = await db.entry.create({
      data: {
        boardId: board.id,
        authorId: item.who === "her" ? her.id : him.id,
        sticker: item.sticker,
        title: item.title,
        note: item.note ?? null,
        points: item.points ?? 1,
        happenedAt,
        createdAt: happenedAt,
        tilt: Math.round((Math.random() * 5 - 2.5) * 100) / 100,
        tape: Math.floor(Math.random() * 5),
      },
    });

    for (let index = 0; index < (item.photos ?? 0); index++) {
      const full = await syntheticPhoto(photoSeed++);
      const thumb = await sharp(full).resize(600, 600, { fit: "inside" }).jpeg({ quality: 72 }).toBuffer();
      const stem = `boards/${board.id}/${entry.id}/${randomSlug(12)}`;

      await storage.put(`${stem}-orig.jpg`, full, "image/jpeg");
      await storage.put(`${stem}-thumb.jpg`, thumb, "image/jpeg");

      await db.photo.create({
        data: {
          entryId: entry.id,
          originalKey: `${stem}-orig.jpg`,
          thumbKey: `${stem}-thumb.jpg`,
          contentType: "image/jpeg",
          width: 900,
          height: 900,
          bytes: full.byteLength,
          position: index,
        },
      });
    }
  }

  // A couple of reactions, so the card footers are not empty.
  const [first, second] = await db.entry.findMany({
    where: { boardId: board.id },
    orderBy: { createdAt: "desc" },
    take: 2,
  });
  if (first) {
    await db.reaction.create({ data: { entryId: first.id, userId: him.id, emoji: "🙄" } });
  }
  if (second) {
    await db.reaction.create({ data: { entryId: second.id, userId: her.id, emoji: "🏆" } });
  }

  console.log(
    [
      "",
      "Seeded.",
      `  Board:  ${board.name}  →  /b/${board.slug}`,
      `  People: @${him.username} (him@demo.local) and @${her.username} (her@demo.local)`,
      "",
      "Open http://localhost:3000, pick one of them, then open a second window",
      "and pick the other.",
      "",
    ].join("\n"),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
