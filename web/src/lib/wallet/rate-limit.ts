import { sql } from "../db";

export async function assertRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  const now = new Date();
  const rows = await sql<{ window_start: string; count: number }>(
    "select window_start::text, count from wallet_rate_limits where key = $1",
    [key],
  );
  const row = rows[0];
  if (!row) {
    await sql(
      `insert into wallet_rate_limits (key, window_start, count)
       values ($1, $2, 1)
       on conflict (key) do update set window_start = excluded.window_start, count = 1`,
      [key, now.toISOString()],
    );
    return;
  }
  const started = new Date(row.window_start).getTime();
  if (now.getTime() - started > windowMs) {
    await sql(
      `update wallet_rate_limits set window_start = $2, count = 1 where key = $1`,
      [key, now.toISOString()],
    );
    return;
  }
  if (row.count >= limit) {
    throw new Error("Rate limit exceeded");
  }
  await sql(
    `update wallet_rate_limits set count = count + 1 where key = $1`,
    [key],
  );
}
