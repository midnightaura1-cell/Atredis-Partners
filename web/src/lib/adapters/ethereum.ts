/**
 * Ethereum adapter — Proof-of-Stake account model + EVM.
 * Uses public JSON-RPC only. Never invent block numbers or gas prices.
 */
import { fetchWithTimeout } from "../http";
import type { AdapterResult, EthereumSummary } from "./types";

const ETH_RPC =
  process.env.ETH_RPC_URL?.trim() || "https://ethereum.publicnode.com";

async function ethCall<T>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetchWithTimeout(ETH_RPC, {
    method: "POST",
    timeoutMs: 4000,
    revalidate: 20,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from Ethereum RPC`);
  }
  const body = (await res.json()) as {
    result?: T;
    error?: { message?: string };
  };
  if (body.error) {
    throw new Error(body.error.message || "Ethereum RPC error");
  }
  if (body.result === undefined) {
    throw new Error(`Empty result for ${method}`);
  }
  return body.result;
}

function hexToNumber(hex: string): number {
  const n = Number.parseInt(hex, 16);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid hex number: ${hex}`);
  }
  return n;
}

export async function fetchEthereumSummary(): Promise<
  AdapterResult<EthereumSummary>
> {
  const fetchedAt = new Date().toISOString();
  try {
    const [block, gasPrice, chainIdHex] = await Promise.all([
      ethCall<{ number: string; hash: string }>("eth_getBlockByNumber", [
        "latest",
        false,
      ]),
      ethCall<string>("eth_gasPrice").catch(() => undefined),
      ethCall<string>("eth_chainId").catch(() => undefined),
    ]);
    if (!block?.hash || !block.number) {
      throw new Error("Missing block from Ethereum RPC");
    }
    return {
      available: true,
      chainId: "ethereum",
      source: ETH_RPC,
      fetchedAt,
      consensusModel: "proof-of-stake-account-evm",
      data: {
        latestBlock: hexToNumber(block.number),
        latestBlockHash: block.hash,
        gasPriceWei: gasPrice,
        chainIdHex,
      },
    };
  } catch (error) {
    return {
      available: false,
      chainId: "ethereum",
      source: ETH_RPC,
      fetchedAt,
      consensusModel: "proof-of-stake-account-evm",
      error: error instanceof Error ? error.message : "Ethereum fetch failed",
    };
  }
}
