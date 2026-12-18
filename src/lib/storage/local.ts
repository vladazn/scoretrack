import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import type { PhotoStorage, StoredObject } from "./types";

const ROOT = join(process.cwd(), ".data", "uploads");

function resolveKey(key: string): string {
  // Keys are server-generated, but treat them as untrusted anyway: a "../"
  // slipping through here would be an arbitrary-file-write.
  const target = normalize(join(ROOT, key));
  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    throw new Error(`Refusing to touch a path outside the upload root: ${key}`);
  }
  return target;
}

export class LocalDiskStorage implements PhotoStorage {
  readonly name = "local";

  async put(key: string, data: Buffer, _contentType: string): Promise<void> {
    const target = resolveKey(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async get(key: string): Promise<StoredObject | null> {
    try {
      const body = await readFile(resolveKey(key));
      return { body, contentType: contentTypeFor(key), size: body.byteLength };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(resolveKey(key), { force: true });
  }

  async signedUrl(): Promise<string | null> {
    return null; // Served through /api/photos/[id]/raw instead.
  }
}

function contentTypeFor(key: string): string {
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".webp")) return "image/webp";
  if (key.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}
