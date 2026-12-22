import { cookies } from "next/headers";
import { sql } from "../db";
import { writeAudit } from "./audit";
import {
  getOrCreateRuntimeSecret,
  hashPassword,
  newId,
  newSessionToken,
  sha256Hex,
  verifyPassword,
} from "./crypto";
import { assertRateLimit } from "./rate-limit";
import { hasCurrentNetworkAccounts } from "./portfolio";
import { provisionWalletForUser } from "./provision";
import { mpcProvider } from "./signer";

export const SESSION_COOKIE = "nexus_wallet_session";

export type WalletUser = {
  id: string;
  email: string;
  wallet_status: string;
  wallet_error: string | null;
  provider_wallet_id: string | null;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function registerUser(input: {
  email: string;
  password: string;
  ip?: string | null;
}): Promise<WalletUser> {
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Invalid email");
  }
  if (input.password.length < 10) {
    throw new Error("Password must be at least 10 characters");
  }
  await assertRateLimit(`register:${input.ip ?? "unknown"}`, 8, 60 * 60 * 1000);

  const id = newId("usr");
  const passwordHash = await hashPassword(input.password);
  try {
    await sql(
      `insert into wallet_users (id, email, password_hash)
       values ($1, $2, $3)`,
      [id, email, passwordHash],
    );
  } catch {
    throw new Error("Account already exists");
  }

  await writeAudit({
    userId: id,
    action: "register",
    detail: { email },
    ip: input.ip,
  });

  await provisionWalletForUser(id);
  const user = await getUserById(id);
  if (!user) throw new Error("Registration failed");
  return user;
}

export async function loginUser(input: {
  email: string;
  password: string;
  ip?: string | null;
}): Promise<{ user: WalletUser; token: string }> {
  const email = normalizeEmail(input.email);
  await assertRateLimit(`login:${input.ip ?? "unknown"}`, 12, 15 * 60 * 1000);

  const rows = await sql<{
    id: string;
    email: string;
    password_hash: string;
    wallet_status: string;
    wallet_error: string | null;
    provider_wallet_id: string | null;
  }>(
    `select id, email, password_hash, wallet_status, wallet_error, provider_wallet_id
     from wallet_users where email = $1`,
    [email],
  );
  const row = rows[0];
  if (!row || !(await verifyPassword(input.password, row.password_hash))) {
    await writeAudit({
      action: "login_failed",
      detail: { email },
      ip: input.ip,
    });
    throw new Error("Invalid email or password");
  }

  if (
    row.wallet_status !== "provisioned" ||
    !(await hasCurrentNetworkAccounts(row.id)) ||
    !(await mpcProvider.hasKeys(row.id))
  ) {
    await provisionWalletForUser(row.id);
  }

  const token = newSessionToken();
  const pepper = await getOrCreateRuntimeSecret("session_pepper");
  const tokenHash = sha256Hex(`${pepper}:${token}`);
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await sql(
    `insert into wallet_sessions (id, user_id, token_hash, expires_at)
     values ($1, $2, $3, $4)`,
    [newId("ses"), row.id, tokenHash, expires.toISOString()],
  );
  await writeAudit({
    userId: row.id,
    action: "login",
    detail: {},
    ip: input.ip,
  });

  const user = await getUserById(row.id);
  if (!user) throw new Error("Login failed");
  return { user, token };
}

export async function logoutToken(token: string | undefined): Promise<void> {
  if (!token) return;
  const pepper = await getOrCreateRuntimeSecret("session_pepper");
  const tokenHash = sha256Hex(`${pepper}:${token}`);
  await sql(
    `update wallet_sessions set revoked_at = NOW() where token_hash = $1`,
    [tokenHash],
  );
}

export async function getUserById(id: string): Promise<WalletUser | null> {
  const rows = await sql<WalletUser>(
    `select id, email, wallet_status, wallet_error, provider_wallet_id
     from wallet_users where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Create Nexus addresses for a signed-in user whose wallet was never provisioned. */
export async function ensureWalletProvisioned(
  user: WalletUser,
): Promise<WalletUser> {
  const ready =
    user.wallet_status === "provisioned" &&
    (await hasCurrentNetworkAccounts(user.id)) &&
    (await mpcProvider.hasKeys(user.id));
  if (ready) {
    if (user.wallet_error) {
      await sql(
        `update wallet_users set wallet_error = null where id = $1`,
        [user.id],
      );
      return { ...user, wallet_error: null };
    }
    return user;
  }
  await provisionWalletForUser(user.id);
  return (await getUserById(user.id)) ?? user;
}

export async function getSessionUser(
  token: string | undefined,
): Promise<WalletUser | null> {
  if (!token) return null;
  const pepper = await getOrCreateRuntimeSecret("session_pepper");
  const tokenHash = sha256Hex(`${pepper}:${token}`);
  const rows = await sql<WalletUser>(
    `select u.id, u.email, u.wallet_status, u.wallet_error, u.provider_wallet_id
     from wallet_sessions s
     join wallet_users u on u.id = s.user_id
     where s.token_hash = $1
       and s.revoked_at is null
       and s.expires_at > NOW()`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function requireUser(): Promise<WalletUser> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const user = await getSessionUser(token);
  if (!user) {
    throw new Error("Authentication required");
  }
  return ensureWalletProvisioned(user);
}

export function sessionCookieOptions(maxAgeSec = 7 * 24 * 60 * 60) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSec,
  };
}
