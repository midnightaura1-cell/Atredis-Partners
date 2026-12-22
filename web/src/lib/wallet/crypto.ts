import {
  createHash,
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { sql } from "../db";

const scrypt = promisify(scryptCb);

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(16).toString("hex")}`;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [algo, salt, hash] = stored.split(":");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export async function getOrCreateRuntimeSecret(name: string): Promise<string> {
  const existing = await sql<{ value: string }>(
    "select value from wallet_runtime_secrets where name = $1",
    [name],
  );
  if (existing[0]?.value) return existing[0].value;
  const value = randomBytes(32).toString("hex");
  await sql(
    `insert into wallet_runtime_secrets (name, value) values ($1, $2)
     on conflict (name) do nothing`,
    [name, value],
  );
  const again = await sql<{ value: string }>(
    "select value from wallet_runtime_secrets where name = $1",
    [name],
  );
  return again[0]?.value ?? value;
}

export function newSessionToken(): string {
  return randomBytes(32).toString("hex");
}

export function newNonce(): string {
  return randomBytes(16).toString("hex");
}
