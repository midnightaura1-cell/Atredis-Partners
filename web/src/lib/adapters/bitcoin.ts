/**
 * Bitcoin adapter — Proof-of-Work + UTXO model.
 * Data sourced from public Blockstream / mempool.space APIs only.
 * Never invent tip height, mempool, or UTXO figures.
 */
import { fetchWithTimeout } from "../http";
import type { AdapterResult, BitcoinSummary } from "./types";

const BLOCKSTREAM = "https://blockstream.info/api";
const MEMPOOL = "https://mempool.space/api";

async function fetchText(url: string): Promise<string> {
  const res = await fetchWithTimeout(url, {
    timeoutMs: 4000,
    revalidate: 0,
    cache: "no-store",
    headers: { accept: "text/plain, application/json" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return (await res.text()).trim();
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetchWithTimeout(url, {
    timeoutMs: 4000,
    revalidate: 0,
    cache: "no-store",
    headers: { accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return (await res.json()) as T;
}

export async function fetchBitcoinSummary(): Promise<
  AdapterResult<BitcoinSummary>
> {
  const fetchedAt = new Date().toISOString();
  const source = `${BLOCKSTREAM} + ${MEMPOOL}`;
  try {
    const [tipHeightRaw, tipHash, mempool] = await Promise.all([
      fetchText(`${BLOCKSTREAM}/blocks/tip/height`),
      fetchText(`${BLOCKSTREAM}/blocks/tip/hash`),
      fetchJson<{ count: number; vsize: number }>(`${MEMPOOL}/mempool`).catch(
        () => null,
      ),
    ]);

    const tipHeight = Number.parseInt(tipHeightRaw, 10);
    if (
      !Number.isFinite(tipHeight) ||
      typeof tipHash !== "string" ||
      tipHash.length < 8
    ) {
      throw new Error("Invalid tip response from Blockstream");
    }

    return {
      available: true,
      chainId: "bitcoin",
      source,
      fetchedAt,
      consensusModel: "proof-of-work-utxo",
      data: {
        tipHeight,
        tipHash,
        mempoolTxCount: mempool?.count,
        mempoolVsize: mempool?.vsize,
      },
    };
  } catch (error) {
    return {
      available: false,
      chainId: "bitcoin",
      source,
      fetchedAt,
      consensusModel: "proof-of-work-utxo",
      error: error instanceof Error ? error.message : "Bitcoin fetch failed",
    };
  }
}
