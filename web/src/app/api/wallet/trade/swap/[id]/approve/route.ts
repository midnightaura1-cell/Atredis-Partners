import { requireUser } from "@/lib/wallet/auth";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { approveSwap } from "@/lib/wallet/trade";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    const body = (await request.json()) as { approvalNonce?: string };
    if (!body.approvalNonce) return jsonError("approvalNonce required");
    const intent = await approveSwap({
      user,
      intentId: id,
      approvalNonce: body.approvalNonce,
      ip: clientIp(request),
    });
    return Response.json({ ok: true, intent });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Swap approval failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
