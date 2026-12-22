import { requireUser } from "@/lib/wallet/auth";
import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";
import { quoteFiat, quoteSwap, type FiatSide } from "@/lib/wallet/trade";

export const dynamic = "force-dynamic";

const CHAINS = new Set(["bitcoin", "ethereum", "solana", "cosmos"]);

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`quote:${user.id}`, 40, 60 * 1000);
    const body = (await request.json()) as {
      kind?: "fiat" | "swap";
      side?: FiatSide;
      chain?: WalletChain;
      amount?: string;
      direction?: "sell-native" | "buy-native";
    };
    if (!body.chain || !CHAINS.has(body.chain) || !body.amount) {
      return jsonError("chain and amount are required");
    }
    if (body.kind === "swap") {
      const quote = await quoteSwap({
        chain: body.chain,
        amount: body.amount,
        direction: body.direction === "buy-native" ? "buy-native" : "sell-native",
      });
      return Response.json({ ok: true, quote });
    }
    const quote = await quoteFiat({
      side: body.side === "sell" ? "sell" : "buy",
      chain: body.chain,
      amount: body.amount,
    });
    return Response.json({ ok: true, quote });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Quote unavailable";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
