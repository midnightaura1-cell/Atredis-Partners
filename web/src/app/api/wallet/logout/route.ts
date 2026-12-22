import { cookies } from "next/headers";
import { logoutToken, SESSION_COOKIE } from "@/lib/wallet/auth";
import { assertSameOrigin, jsonError } from "@/lib/wallet/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const jar = await cookies();
    await logoutToken(jar.get(SESSION_COOKIE)?.value);
    jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Logout failed",
      400,
    );
  }
}
