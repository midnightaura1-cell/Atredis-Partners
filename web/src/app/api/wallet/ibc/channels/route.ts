import { requireUser } from "@/lib/wallet/auth";
import { jsonError } from "@/lib/wallet/http";
import { listOpenTransferChannels } from "@/lib/wallet/ibc";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser();
    const channels = await listOpenTransferChannels();
    return Response.json({ ok: true, ...channels });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "IBC channels unavailable";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
