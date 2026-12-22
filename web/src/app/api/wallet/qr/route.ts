import QRCode from "qrcode";
import { requireUser } from "@/lib/wallet/auth";
import type { WalletChain } from "@/lib/wallet/config";
import { jsonError } from "@/lib/wallet/http";
import { listUserAccounts } from "@/lib/wallet/portfolio";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const chain = new URL(request.url).searchParams.get("chain") as WalletChain;
    if (!chain) return jsonError("chain required");
    const accounts = await listUserAccounts(user.id);
    const account = accounts.find((a) => a.chain === chain);
    if (!account) {
      return jsonError(
        "No provisioned deposit address for this chain. Configure Turnkey MPC first.",
        404,
      );
    }
    const dataUrl = await QRCode.toDataURL(account.address, {
      margin: 1,
      width: 240,
      color: { dark: "#0b1220", light: "#ffffff" },
    });
    return Response.json({
      ok: true,
      chain,
      network: account.network,
      address: account.address,
      qrDataUrl: dataUrl,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "QR generation failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
