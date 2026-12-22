import { requireUser } from "@/lib/wallet/auth";
import { verifyBankMicrodeposits } from "@/lib/wallet/fiat";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`fiat-verify:${user.id}`, 6, 60 * 60 * 1000);
    const body = (await request.json()) as {
      amountOne?: string;
      amountTwo?: string;
      descriptorCode?: string;
      authorized?: boolean;
    };
    const state = await verifyBankMicrodeposits({
      user,
      amountOne: body.amountOne,
      amountTwo: body.amountTwo,
      descriptorCode: body.descriptorCode,
      authorized: body.authorized === true,
      ip: clientIp(request),
    });
    return Response.json({ ok: true, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Verification failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
