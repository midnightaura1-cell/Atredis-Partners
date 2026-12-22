import { requireUser } from "@/lib/wallet/auth";
import { startInstantBankConnect } from "@/lib/wallet/fiat";
import { assertSameOrigin, jsonError } from "@/lib/wallet/http";
import { assertRateLimit } from "@/lib/wallet/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    await assertRateLimit(`fiat-instant:${user.id}`, 5, 60 * 60 * 1000);
    const body = (await request.json()) as {
      holderName?: string;
      authorized?: boolean;
    };
    const session = await startInstantBankConnect({
      user,
      holderName: body.holderName ?? "",
      authorized: body.authorized === true,
    });
    return Response.json({ ok: true, session });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Instant bank connect failed";
    return jsonError(message, message.includes("Authentication") ? 401 : 400);
  }
}
