import { validateAddress } from "@/lib/wallet/address";
import type { WalletChain } from "@/lib/wallet/config";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { liveBalancesForAccounts } from "@/lib/wallet/kit";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

const CHAINS = new Set(["bitcoin", "ethereum", "solana", "cosmos"]);

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await assertRateLimit(
      `kit-balances:${clientIp(request) || "unknown"}`,
      60,
      60 * 1000,
    );
    const body = (await request.json()) as {
      accounts?: Array<{ chain?: string; address?: string }>;
    };
    const accounts = (body.accounts ?? [])
      .filter(
        (row): row is { chain: WalletChain; address: string } =>
          Boolean(row.chain && CHAINS.has(row.chain) && row.address),
      )
      .map((row) => {
        validateAddress(row.chain, row.address);
        return { chain: row.chain, address: row.address.trim() };
      });
    const portfolio = await liveBalancesForAccounts(accounts);
    return Response.json({ ok: true, portfolio });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Balances unavailable";
    return jsonError(message, 400);
  }
}
