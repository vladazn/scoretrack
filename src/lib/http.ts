import { NextResponse } from "next/server";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export const badRequest = (m: string) => new ApiError(400, m);
export const unauthorized = (m = "Sign in first.") => new ApiError(401, m);
export const forbidden = (m = "You do not have access to that.") => new ApiError(403, m);
export const notFound = (m = "Not found.") => new ApiError(404, m);

type Handler<T> = () => Promise<T>;

/**
 * Wraps a route handler so thrown ApiErrors become clean JSON responses and
 * anything else becomes a 500 without leaking internals to the client.
 */
export async function route<T>(handler: Handler<T>): Promise<NextResponse> {
  try {
    const data = await handler();
    return NextResponse.json(data ?? { ok: true });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[api] unhandled error:", error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw badRequest("Expected a JSON body.");
  }
}

export function str(value: unknown, field: string, { max = 500, required = false } = {}): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw badRequest(`${field} is required.`);
    return null;
  }
  if (typeof value !== "string") throw badRequest(`${field} must be text.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw badRequest(`${field} is required.`);
  if (trimmed.length > max) throw badRequest(`${field} must be ${max} characters or fewer.`);
  return trimmed || null;
}

export function normaliseEmail(value: unknown): string {
  const email = str(value, "Email", { max: 320, required: true })!.toLowerCase();
  // Deliberately permissive: one @, something either side, a dot in the host.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest("That email address looks wrong.");
  return email;
}
