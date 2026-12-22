import { CHAIN_CONFIGS, type WalletChain } from "@/lib/wallet/config";
import { getWalletAdapter } from "@/lib/wallet/chains";
import { jsonError } from "@/lib/wallet/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chain = url.searchParams.get("chain") as WalletChain;
    const txHash = url.searchParams.get("txHash")?.trim() || "";
    if (!chain || !CHAIN_CONFIGS[chain]) return jsonError("chain required");
    if (!txHash) return jsonError("txHash required");
    const status = await getWalletAdapter(chain).getConfirmation(txHash);
    return Response.json({ ok: true, chain, txHash, status });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Status unavailable";
    return jsonError(message, 400);
  }
}
