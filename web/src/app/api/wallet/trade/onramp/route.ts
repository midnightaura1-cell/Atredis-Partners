import { requireUser } from "@/lib/wallet/auth";
import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, jsonError } from "@/lib/wallet/http";
import { createFiatCheckout, fiatCheckoutStatus } from "@/lib/wallet/onramp";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

const CHAINS = new Set(["bitcoin", "ethereum", "solana", "cosmos"]);

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const chain = new URL(request.url).searchParams.get("chain") as WalletChain | null;
    if (!chain || !CHAINS.has(chain)) {
      return jsonError("chain is required");
    }
    const status = await fiatCheckoutStatus({ user, chain });
    return Response.json({ ok: true, status });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Fiat checkout unavailable";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`onramp:${user.id}`, 10, 60 * 1000);
    const body = (await request.json()) as {
      chain?: WalletChain;
      amount?: string;
    };
    if (!body.chain || !CHAINS.has(body.chain) || !body.amount) {
      return jsonError("chain and amount are required");
    }
    const checkout = await createFiatCheckout({
      user,
      chain: body.chain,
      fiatAmount: body.amount,
    });
    return Response.json({ ok: true, checkout });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Fiat checkout unavailable";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
