import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { broadcastKitSigned } from "@/lib/wallet/kit";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await assertRateLimit(
      `kit-broadcast:${clientIp(request) || "unknown"}`,
      20,
      60 * 60 * 1000,
    );
    const body = (await request.json()) as {
      chain?: WalletChain;
      signedTransaction?: string;
    };
    if (!body.chain || !body.signedTransaction) {
      return jsonError("chain and signedTransaction are required");
    }
    const result = await broadcastKitSigned({
      chain: body.chain,
      signedTransaction: body.signedTransaction,
    });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Broadcast failed";
    return jsonError(message, 400);
  }
}
