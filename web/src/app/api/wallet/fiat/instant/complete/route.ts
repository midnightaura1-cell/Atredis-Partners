import { requireUser } from "@/lib/wallet/auth";
import { completeInstantBankConnect } from "@/lib/wallet/fiat";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`fiat-instant-complete:${user.id}`, 8, 60 * 60 * 1000);
    const body = (await request.json()) as {
      setupIntentId?: string;
      authorized?: boolean;
    };
    if (!body.setupIntentId) return jsonError("setupIntentId is required");
    const state = await completeInstantBankConnect({
      user,
      setupIntentId: body.setupIntentId,
      authorized: body.authorized === true,
      ip: clientIp(request),
    });
    return Response.json({ ok: true, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Instant bank connect failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
