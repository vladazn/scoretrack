import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { pendingInvitesFor } from "@/lib/invites";

export const dynamic = "force-dynamic";

/** Board invites addressed to my @handle and still waiting. */
export async function GET() {
  return route(async () => {
    const me = await requireUser();
    return { invites: await pendingInvitesFor(me.id) };
  });
}
