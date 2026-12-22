import { requireUser } from "@/lib/wallet/auth";
import { jsonError } from "@/lib/wallet/http";
import { refreshIntentStatus } from "@/lib/wallet/intents";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const intent = await refreshIntentStatus(user.id, id);
    if (!intent) return jsonError("Intent not found", 404);
    return Response.json({ ok: true, intent });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load intent";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
