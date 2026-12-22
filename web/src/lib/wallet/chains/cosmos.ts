import { fetchWithTimeout } from "../../http";
import { formatAtomic } from "../amounts";
import { CHAIN_CONFIGS } from "../config";
import type {
  BalanceResult,
  BroadcastResult,
  ConfirmationStatus,
  FeeEstimate,
  UnsignedTransfer,
  WalletChainAdapter,
} from "./types";

const CFG = CHAIN_CONFIGS.cosmos;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetchWithTimeout(url, {
    timeoutMs: 6000,
    revalidate: 15,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return (await res.json()) as T;
}

/**
 * Cosmos Hub theta testnet adapter.
 * Balance/fee/confirmation reads use public REST.
 * Signing/broadcast of bank sends and IBC transfers require Turnkey + full
 * protobuf construction; until that path is end-to-end tested, mutating calls
 * fail closed instead of fabricating transactions.
 */
export const cosmosWalletAdapter: WalletChainAdapter = {
  chain: "cosmos",

  async getBalance(address: string): Promise<BalanceResult> {
    const source = `${CFG.rpcUrl}/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=uatom`;
    try {
      const data = await getJson<{ balance?: { amount?: string } }>(source);
      const atomic = BigInt(data.balance?.amount ?? "0");
      return {
        available: true,
        chain: "cosmos",
        network: CFG.network,
        address,
        asset: "ATOM",
        atomic: atomic.toString(),
        display: formatAtomic(atomic, 6),
        source,
      };
    } catch (error) {
      return {
        available: false,
        chain: "cosmos",
        network: CFG.network,
        address,
        asset: "ATOM",
        atomic: null,
        display: null,
        source,
        error: error instanceof Error ? error.message : "Balance fetch failed",
      };
    }
  },

  async estimateFee(): Promise<FeeEstimate> {
    // Theta commonly uses a modest gas price; still refuse to invent if REST is down.
    const source = `${CFG.rpcUrl}/cosmos/base/tendermint/v1beta1/node_info`;
    try {
      await getJson(source);
      const feeAtomic = 5000n; // 0.005 ATOM typical testnet fee budget
      return {
        available: true,
        feeAtomic: feeAtomic.toString(),
        feeDisplay: formatAtomic(feeAtomic, 6),
        feeAsset: "ATOM",
        source: `${source} (fee budget; live simulation pending full signing path)`,
      };
    } catch (error) {
      return {
        available: false,
        feeAtomic: null,
        feeDisplay: null,
        feeAsset: "ATOM",
        source,
        error: error instanceof Error ? error.message : "Fee check failed",
      };
    }
  },

  async buildUnsignedTransfer(): Promise<UnsignedTransfer> {
    throw new Error(
      "Cosmos bank/IBC unsigned transaction construction is not end-to-end verified yet. Transfers remain disabled.",
    );
  },

  async signAndBroadcast(): Promise<BroadcastResult> {
    throw new Error(
      "Cosmos signing and broadcast are not end-to-end verified yet. Transfers remain disabled.",
    );
  },

  async broadcastSigned(): Promise<BroadcastResult> {
    throw new Error(
      "Cosmos signing and broadcast are not end-to-end verified yet. Transfers remain disabled.",
    );
  },

  async getConfirmation(txHash: string): Promise<ConfirmationStatus> {
    const source = `${CFG.rpcUrl}/cosmos/tx/v1beta1/txs/${txHash}`;
    try {
      const data = await getJson<{
        tx_response?: { code?: number; height?: string };
      }>(source);
      const height = data.tx_response?.height
        ? Number.parseInt(data.tx_response.height, 10)
        : null;
      return {
        found: Boolean(data.tx_response),
        confirmations: height ? 1 : 0,
        confirmed: data.tx_response?.code === 0,
        failed: (data.tx_response?.code ?? 0) !== 0,
        source,
      };
    } catch (error) {
      return {
        found: false,
        confirmations: null,
        confirmed: false,
        failed: false,
        source,
        error: error instanceof Error ? error.message : "Status fetch failed",
      };
    }
  },
};
