import { requireUser } from "@/lib/wallet/auth";
import { getFiatState } from "@/lib/wallet/fiat";
import { jsonError } from "@/lib/wallet/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const state = await getFiatState(user);
    return Response.json({ ok: true, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Fiat account unavailable";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
