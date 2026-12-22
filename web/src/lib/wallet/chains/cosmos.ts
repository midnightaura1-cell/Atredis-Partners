import { fetchWithTimeout } from "../../http";
import { formatAtomic } from "../amounts";
import {
  broadcastCosmosTx,
  buildCosmosUnsigned,
  signAndBroadcastCosmos,
} from "../cosmos-tx";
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
 * Cosmos Hub mainnet (cosmoshub-4) adapter.
 * Balances come from public REST. Bank and IBC sends are built locally and
 * signed by the Nexus server signer. The path is not marked end-to-end verified.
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

  async estimateFee(input): Promise<FeeEstimate> {
    try {
      const built = await buildCosmosUnsigned({
        from: input.from,
        to: input.to,
        amountAtomic: input.amountAtomic,
      });
      return {
        available: true,
        feeAtomic: built.feeAtomic,
        feeDisplay: built.feeDisplay,
        feeAsset: "ATOM",
        source: String(built.metadata.source ?? CFG.rpcUrl),
      };
    } catch (error) {
      return {
        available: false,
        feeAtomic: null,
        feeDisplay: null,
        feeAsset: "ATOM",
        source: CFG.rpcUrl,
        error: error instanceof Error ? error.message : "Fee check failed",
      };
    }
  },

  async buildUnsignedTransfer(input): Promise<UnsignedTransfer> {
    return buildCosmosUnsigned({
      from: input.from,
      to: input.to,
      amountAtomic: input.amountAtomic,
      denom: input.denom,
      sourceChannel: input.sourceChannel,
    });
  },

  async signAndBroadcast(input): Promise<BroadcastResult> {
    return signAndBroadcastCosmos(input.from, input.unsigned.unsignedPayload);
  },

  async broadcastSigned(signedTransaction: string): Promise<BroadcastResult> {
    return broadcastCosmosTx(signedTransaction);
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
