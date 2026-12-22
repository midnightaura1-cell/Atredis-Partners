import { sql } from "../db";
import { newId } from "./crypto";

export async function writeAudit(input: {
  userId?: string | null;
  action: string;
  detail?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  await sql(
    `insert into wallet_audit_log (id, user_id, action, detail, ip)
     values ($1, $2, $3, $4::jsonb, $5)`,
    [
      newId("aud"),
      input.userId ?? null,
      input.action,
      JSON.stringify(input.detail ?? {}),
      input.ip ?? null,
    ],
  );
}
