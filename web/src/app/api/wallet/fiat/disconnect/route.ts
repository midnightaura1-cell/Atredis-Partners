import { requireUser } from "@/lib/wallet/auth";
import { disconnectBank } from "@/lib/wallet/fiat";
import { assertSameOrigin, jsonError } from "@/lib/wallet/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const state = await disconnectBank(user);
    return Response.json({ ok: true, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Disconnect failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
