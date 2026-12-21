/**
 * Solana adapter — Solana runtime / slot model (not EVM).
 * Uses public Solana JSON-RPC only. Never invent slot or txn counts.
 */
import { fetchWithTimeout } from "../http";
import type { AdapterResult, SolanaSummary } from "./types";

const SOL_RPC =
  process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";

async function solCall<T>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetchWithTimeout(SOL_RPC, {
    method: "POST",
    timeoutMs: 4000,
    revalidate: 20,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from Solana RPC`);
  }
  const body = (await res.json()) as {
    result?: T;
    error?: { message?: string };
  };
  if (body.error) {
    throw new Error(body.error.message || "Solana RPC error");
  }
  if (body.result === undefined) {
    throw new Error(`Empty result for ${method}`);
  }
  return body.result;
}

export async function fetchSolanaSummary(): Promise<
  AdapterResult<SolanaSummary>
> {
  const fetchedAt = new Date().toISOString();
  try {
    const [slot, epochInfo, txCount] = await Promise.all([
      solCall<number>("getSlot"),
      solCall<{ epoch: number; blockHeight?: number }>("getEpochInfo").catch(
        () => undefined,
      ),
      solCall<number>("getTransactionCount").catch(() => undefined),
    ]);
    if (typeof slot !== "number" || !Number.isFinite(slot)) {
      throw new Error("Invalid slot from Solana RPC");
    }
    return {
      available: true,
      chainId: "solana",
      source: SOL_RPC,
      fetchedAt,
      consensusModel: "proof-of-stake-solana-runtime",
      data: {
        absoluteSlot: slot,
        transactionCount: txCount,
        epoch: epochInfo?.epoch,
        blockHeight: epochInfo?.blockHeight,
      },
    };
  } catch (error) {
    return {
      available: false,
      chainId: "solana",
      source: SOL_RPC,
      fetchedAt,
      consensusModel: "proof-of-stake-solana-runtime",
      error: error instanceof Error ? error.message : "Solana fetch failed",
    };
  }
}
