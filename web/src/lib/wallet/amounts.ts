export function parseDecimalToAtomic(
  amount: string,
  decimals: number,
): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error("Amount must be a positive decimal");
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > decimals) {
    throw new Error(`Amount has more than ${decimals} decimal places`);
  }
  const padded = frac.padEnd(decimals, "0");
  const atomic = BigInt(whole + padded);
  if (atomic <= 0n) throw new Error("Amount must be greater than zero");
  return atomic;
}

export function formatAtomic(amount: bigint, decimals: number): string {
  const negative = amount < 0n;
  const value = negative ? -amount : amount;
  const raw = value.toString().padStart(decimals + 1, "0");
  const whole = raw.slice(0, -decimals) || "0";
  const frac = raw.slice(-decimals).replace(/0+$/, "");
  const out = frac ? `${whole}.${frac}` : whole;
  return negative ? `-${out}` : out;
}
