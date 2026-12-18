export type StoredObject = {
  body: Buffer;
  contentType: string;
  size: number;
};

export interface PhotoStorage {
  readonly name: string;

  put(key: string, data: Buffer, contentType: string): Promise<void>;

  /** Reads an object back. Returns null when the key is gone. */
  get(key: string): Promise<StoredObject | null>;

  delete(key: string): Promise<void>;

  /**
   * A URL the browser can load directly, when the driver supports one. Local
   * disk returns null and callers fall back to streaming through the API,
   * which also keeps board-membership checks in force.
   */
  signedUrl(key: string, ttlSeconds?: number): Promise<string | null>;
}
