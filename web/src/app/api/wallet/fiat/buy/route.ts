import { requireUser } from "@/lib/wallet/auth";
import type { WalletChain } from "@/lib/wallet/config";
import { buyCryptoFromFiat } from "@/lib/wallet/fiat";
import { assertSameOrigin, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

const CHAINS = new Set(["bitcoin", "ethereum", "solana", "cosmos"]);

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`fiat-buy:${user.id}`, 8, 60 * 1000);
    const body = (await request.json()) as {
      chain?: WalletChain;
      amount?: string;
      authorized?: boolean;
    };
    if (!body.chain || !CHAINS.has(body.chain) || !body.amount) {
      return jsonError("chain and amount are required");
    }
    const result = await buyCryptoFromFiat({
      user,
      chain: body.chain,
      amount: body.amount,
      authorized: body.authorized === true,
    });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Fiat buy failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
