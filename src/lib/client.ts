"use client";

import { DEMO_USER_HEADER } from "./constants";

/**
 * In demo mode the signed-in identity lives in sessionStorage, which is scoped
 * to one browser window. That is the whole trick behind the local demo: open a
 * second window, pick the other person, and the two sides of a board can be
 * driven side by side without separate browser profiles.
 *
 * In production this is never set and the session cookie does the work.
 */
const DEMO_KEY = "scoretrack.demoUserId";

export function getDemoUserId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(DEMO_KEY);
  } catch {
    // Private-mode browsers can throw on access; fall back to the cookie.
    return null;
  }
}

export function setDemoUserId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) window.sessionStorage.setItem(DEMO_KEY, id);
    else window.sessionStorage.removeItem(DEMO_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * `<img src>` cannot carry the demo identity header, and the session cookie is
 * shared between windows, so in demo mode it may name a different person than
 * the window is acting as. Image URLs therefore carry the demo identity as a
 * query parameter, which the raw-photo route honours only when AUTH_MODE=demo.
 */
export function withIdentity(url: string): string {
  const demoUserId = getDemoUserId();
  if (!demoUserId || /^https?:\/\//i.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}as=${encodeURIComponent(demoUserId)}`;
}

/**
 * Same-origin URL for a photo. Drawing needs this rather than a Cloud Storage
 * signed URL: a cross-origin image taints the canvas and `toBlob` would throw.
 */

export class ApiClientError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiClientError";
  }
}

type ApiInit = Omit<RequestInit, "body"> & { body?: unknown };

/**
 * Thin fetch wrapper: adds the demo identity header, JSON-encodes plain object
 * bodies (passing FormData straight through), and turns error responses into
 * a thrown ApiClientError carrying the server's message.
 */
export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const headers = new Headers(init.headers);

  const demoUserId = getDemoUserId();
  if (demoUserId) headers.set(DEMO_USER_HEADER, demoUserId);

  let body: BodyInit | undefined;
  if (init.body instanceof FormData) {
    // Let the browser set the multipart boundary.
    body = init.body;
  } else if (init.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body);
  }

  const response = await fetch(path, {
    ...init,
    headers,
    body,
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiClientError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
