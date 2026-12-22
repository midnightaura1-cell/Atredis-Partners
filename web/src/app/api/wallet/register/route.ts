import { cookies } from "next/headers";
import {
  loginUser,
  registerUser,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/wallet/auth";
import { assertSameOrigin, clientIp, jsonError } from "@/lib/wallet/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const user = await registerUser({
      email: body.email ?? "",
      password: body.password ?? "",
      ip: clientIp(request),
    });
    const { token } = await loginUser({
      email: body.email ?? "",
      password: body.password ?? "",
      ip: clientIp(request),
    });
    const jar = await cookies();
    jar.set(SESSION_COOKIE, token, sessionCookieOptions());
    return Response.json({ ok: true, user });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Registration failed",
      400,
    );
  }
}
