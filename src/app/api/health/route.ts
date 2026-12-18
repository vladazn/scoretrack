import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Liveness plus a real database round-trip, so a Cloud Run revision that
 * cannot reach Cloud SQL fails its health check instead of serving errors.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[health] database unreachable:", error);
    return Response.json({ ok: false, error: "database unreachable" }, { status: 503 });
  }
}
