import { requireUser } from "@/lib/wallet/auth";
import { jsonError } from "@/lib/wallet/http";
import { buildPortfolio } from "@/lib/wallet/portfolio";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const portfolio = await buildPortfolio(user);
    return Response.json({ ok: true, portfolio });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Portfolio unavailable";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
