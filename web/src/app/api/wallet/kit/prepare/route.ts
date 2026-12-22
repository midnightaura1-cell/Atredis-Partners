import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { prepareKitTransfer } from "@/lib/wallet/kit";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await assertRateLimit(
      `kit-prepare:${clientIp(request) || "unknown"}`,
      20,
      60 * 60 * 1000,
    );
    const body = (await request.json()) as {
      chain?: WalletChain;
      from?: string;
      to?: string;
      amount?: string;
    };
    if (!body.chain || !body.from || !body.to || !body.amount) {
      return jsonError("chain, from, to, and amount are required");
    }
    const prepared = await prepareKitTransfer({
      chain: body.chain,
      from: body.from,
      to: body.to,
      amount: body.amount,
    });
    return Response.json({ ok: true, prepared });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to prepare transfer";
    return jsonError(message, 400);
  }
}
