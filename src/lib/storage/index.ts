import type { PhotoStorage } from "./types";
import { LocalDiskStorage } from "./local";
import { GcsStorage } from "./gcs";

export type { PhotoStorage } from "./types";

let cached: PhotoStorage | null = null;

/**
 * Photo bytes never touch the database. Locally they land in ./.data/uploads;
 * in GCP they go to a Cloud Storage bucket. Everything above this boundary
 * only knows about opaque string keys, so switching is an env var.
 */
export function storage(): PhotoStorage {
  if (cached) return cached;

  const driver = process.env.STORAGE_DRIVER ?? "local";
  if (driver === "gcs") {
    const bucket = process.env.GCS_BUCKET;
    if (!bucket) throw new Error("STORAGE_DRIVER=gcs requires GCS_BUCKET to be set.");
    cached = new GcsStorage(bucket);
  } else {
    cached = new LocalDiskStorage();
  }
  return cached;
}
