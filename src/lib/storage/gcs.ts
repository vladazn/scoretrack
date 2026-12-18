import type { Bucket } from "@google-cloud/storage";
import type { PhotoStorage, StoredObject } from "./types";

/**
 * Cloud Storage driver. On Cloud Run the attached service account is picked up
 * from the metadata server, so no key file is needed — grant it
 * roles/storage.objectAdmin on the bucket. Locally, point
 * GOOGLE_APPLICATION_CREDENTIALS at a key file.
 *
 * Signed URLs need a service account that can sign: either a key file, or the
 * iam.serviceAccountTokenCreator role on itself so IAM SignBlob can be used.
 * When signing is unavailable we quietly fall back to streaming through the
 * API, so a misconfigured bucket degrades instead of breaking.
 */
export class GcsStorage implements PhotoStorage {
  readonly name = "gcs";
  private bucketName: string;
  private bucketPromise: Promise<Bucket> | null = null;
  private signingBroken = false;

  constructor(bucketName: string) {
    this.bucketName = bucketName;
  }

  private async bucket(): Promise<Bucket> {
    if (!this.bucketPromise) {
      this.bucketPromise = import("@google-cloud/storage").then(
        ({ Storage }) => new Storage().bucket(this.bucketName),
      );
    }
    return this.bucketPromise;
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    const bucket = await this.bucket();
    await bucket.file(key).save(data, {
      contentType,
      resumable: false,
      metadata: { cacheControl: "private, max-age=31536000" },
    });
  }

  async get(key: string): Promise<StoredObject | null> {
    const bucket = await this.bucket();
    const file = bucket.file(key);
    try {
      const [body] = await file.download();
      const [metadata] = await file.getMetadata();
      return {
        body,
        contentType: metadata.contentType ?? "image/jpeg",
        size: body.byteLength,
      };
    } catch (error) {
      if ((error as { code?: number }).code === 404) return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    const bucket = await this.bucket();
    await bucket.file(key).delete({ ignoreNotFound: true });
  }

  async signedUrl(key: string, ttlSeconds = 900): Promise<string | null> {
    if (this.signingBroken) return null;
    try {
      const bucket = await this.bucket();
      const [url] = await bucket.file(key).getSignedUrl({
        version: "v4",
        action: "read",
        expires: Date.now() + ttlSeconds * 1000,
      });
      return url;
    } catch (error) {
      console.warn("[storage] GCS signing unavailable, falling back to proxy:", error);
      this.signingBroken = true;
      return null;
    }
  }
}
