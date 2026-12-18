import { endSession } from "@/lib/auth";
import { seeOther } from "@/lib/lite-html";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await endSession();
  return seeOther("/lite", request);
}
