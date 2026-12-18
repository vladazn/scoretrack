import { endSession } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  return route(async () => {
    await endSession();
    return { ok: true };
  });
}
