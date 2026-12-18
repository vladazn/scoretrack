import sharp from "sharp";
import { PHOTO_MAX_EDGE, THUMB_MAX_EDGE } from "./config";
import { badRequest } from "./http";

export type ProcessedImage = {
  full: Buffer;
  thumb: Buffer;
  width: number;
  height: number;
  contentType: "image/jpeg";
};

const ALLOWED = new Set(["jpeg", "jpg", "png", "webp", "gif", "avif", "heif", "tiff"]);

/**
 * Phone photos arrive huge and rotated. This re-encodes every upload to a
 * sane-sized JPEG plus a thumbnail, honouring EXIF orientation and dropping
 * all other metadata (which is where GPS coordinates live).
 */
export async function processUpload(input: Buffer): Promise<ProcessedImage> {
  let pipeline = sharp(input, { failOn: "none" });

  const metadata = await pipeline.metadata().catch(() => null);
  if (!metadata?.format || !ALLOWED.has(metadata.format)) {
    throw badRequest("That file does not look like an image we can read.");
  }

  // .rotate() with no argument bakes in the EXIF orientation and clears the tag.
  pipeline = pipeline.rotate();

  const full = await pipeline
    .clone()
    .resize({
      width: PHOTO_MAX_EDGE,
      height: PHOTO_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });

  const thumb = await pipeline
    .clone()
    .resize({
      width: THUMB_MAX_EDGE,
      height: THUMB_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer();

  return {
    full: full.data,
    thumb,
    width: full.info.width,
    height: full.info.height,
    contentType: "image/jpeg",
  };
}
