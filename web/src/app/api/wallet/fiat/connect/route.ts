import { requireUser } from "@/lib/wallet/auth";
import { connectBankAndSendMicrodeposits } from "@/lib/wallet/fiat";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`fiat-connect:${user.id}`, 5, 60 * 60 * 1000);
    const body = (await request.json()) as {
      holderName?: string;
      accountType?: string;
      routingNumber?: string;
      accountNumber?: string;
      authorized?: boolean;
    };
    const state = await connectBankAndSendMicrodeposits({
      user,
      holderName: body.holderName ?? "",
      accountType: body.accountType ?? "",
      routingNumber: body.routingNumber ?? "",
      accountNumber: body.accountNumber ?? "",
      authorized: body.authorized === true,
      ip:
        clientIp(request) ??
        (request.headers.get("host")?.startsWith("localhost") ||
        request.headers.get("host")?.startsWith("127.0.0.1")
          ? "127.0.0.1"
          : null),
      userAgent: request.headers.get("user-agent"),
    });
    return Response.json({ ok: true, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bank connection failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
