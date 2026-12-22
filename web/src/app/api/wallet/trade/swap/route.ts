import { requireUser } from "@/lib/wallet/auth";
import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { prepareSwap } from "@/lib/wallet/trade";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = (await request.json()) as {
      chain?: WalletChain;
      amount?: string;
      direction?: "sell-native" | "buy-native";
      clientRequestId?: string;
    };
    if (!body.chain || !body.amount || !body.clientRequestId) {
      return jsonError("chain, amount, and clientRequestId are required");
    }
    const intent = await prepareSwap({
      user,
      chain: body.chain,
      amount: body.amount,
      direction: body.direction === "buy-native" ? "buy-native" : "sell-native",
      clientRequestId: body.clientRequestId,
      ip: clientIp(request),
    });
    return Response.json({ ok: true, intent });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to prepare swap";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
