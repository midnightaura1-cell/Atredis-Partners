import { requireUser } from "@/lib/wallet/auth";
import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { createIntent, listIntents } from "@/lib/wallet/intents";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const intents = await listIntents(user.id);
    return Response.json({ ok: true, intents });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to list transactions";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = (await request.json()) as {
      chain?: WalletChain;
      toAddress?: string;
      amount?: string;
      clientRequestId?: string;
      denom?: string;
      sourceChannel?: string;
    };
    if (!body.chain || !body.toAddress || !body.amount || !body.clientRequestId) {
      return jsonError("chain, toAddress, amount, and clientRequestId required");
    }
    const intent = await createIntent({
      user,
      chain: body.chain,
      toAddress: body.toAddress,
      amount: body.amount,
      clientRequestId: body.clientRequestId,
      ip: clientIp(request),
      denom: body.denom,
      sourceChannel: body.sourceChannel,
    });
    return Response.json({ ok: true, intent });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to create intent";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
