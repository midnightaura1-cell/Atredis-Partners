import QRCode from "qrcode";
import { validateAddress } from "@/lib/wallet/address";
import { CHAIN_CONFIGS, type WalletChain } from "@/lib/wallet/config";
import { jsonError } from "@/lib/wallet/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const chain = url.searchParams.get("chain") as WalletChain;
    const address = url.searchParams.get("address")?.trim() || "";
    if (!chain || !CHAIN_CONFIGS[chain]) return jsonError("chain required");
    validateAddress(chain, address);
    const dataUrl = await QRCode.toDataURL(address, {
      margin: 1,
      width: 240,
      color: { dark: "#0b1220", light: "#ffffff" },
    });
    return Response.json({
      ok: true,
      chain,
      network: CHAIN_CONFIGS[chain].network,
      address,
      qrDataUrl: dataUrl,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "QR generation failed";
    return jsonError(message, 400);
  }
}
