import { requireUser } from "@/lib/wallet/auth";
import { depositFiat } from "@/lib/wallet/fiat";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`fiat-deposit:${user.id}`, 5, 60 * 60 * 1000);
    const body = (await request.json()) as { amount?: string; authorized?: boolean };
    const state = await depositFiat({
      user,
      amount: body.amount ?? "",
      authorized: body.authorized === true,
      ip: clientIp(request),
    });
    return Response.json({ ok: true, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Fiat deposit failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
