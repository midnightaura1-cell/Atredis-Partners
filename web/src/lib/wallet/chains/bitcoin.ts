import * as bitcoin from "bitcoinjs-lib";
import { fetchWithTimeout } from "../../http";
import { formatAtomic } from "../amounts";
import { CHAIN_CONFIGS } from "../config";
import { mpcProvider } from "../turnkey";
import type {
  BalanceResult,
  BroadcastResult,
  ConfirmationStatus,
  FeeEstimate,
  UnsignedTransfer,
  WalletChainAdapter,
} from "./types";

const CFG = CHAIN_CONFIGS.bitcoin;
const NETWORK = bitcoin.networks.testnet;

type Utxo = {
  txid: string;
  vout: number;
  value: number;
  status?: { confirmed?: boolean };
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetchWithTimeout(url, {
    timeoutMs: 6000,
    revalidate: 15,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return (await res.json()) as T;
}

export const bitcoinWalletAdapter: WalletChainAdapter = {
  chain: "bitcoin",

  async getBalance(address: string): Promise<BalanceResult> {
    const source = `${CFG.rpcUrl}/address/${address}`;
    try {
      const data = await getJson<{
        chain_stats: { funded_txo_sum: number; spent_txo_sum: number };
        mempool_stats: { funded_txo_sum: number; spent_txo_sum: number };
      }>(source);
      const confirmed =
        data.chain_stats.funded_txo_sum - data.chain_stats.spent_txo_sum;
      const pending =
        data.mempool_stats.funded_txo_sum - data.mempool_stats.spent_txo_sum;
      const atomic = BigInt(confirmed + pending);
      return {
        available: true,
        chain: "bitcoin",
        network: CFG.network,
        address,
        asset: "BTC",
        atomic: atomic.toString(),
        display: formatAtomic(atomic, 8),
        source,
      };
    } catch (error) {
      return {
        available: false,
        chain: "bitcoin",
        network: CFG.network,
        address,
        asset: "BTC",
        atomic: null,
        display: null,
        source,
        error: error instanceof Error ? error.message : "Balance fetch failed",
      };
    }
  },

  async estimateFee(): Promise<FeeEstimate> {
    const source = "https://mempool.space/testnet/api/v1/fees/recommended";
    try {
      const fees = await getJson<{ halfHourFee: number }>(source);
      // Rough 1-in 2-out P2WPKH estimate (~140 vB) using live sat/vB.
      const feeAtomic = BigInt(Math.max(fees.halfHourFee, 1) * 140);
      return {
        available: true,
        feeAtomic: feeAtomic.toString(),
        feeDisplay: formatAtomic(feeAtomic, 8),
        feeAsset: "BTC",
        source,
      };
    } catch (error) {
      return {
        available: false,
        feeAtomic: null,
        feeDisplay: null,
        feeAsset: "BTC",
        source,
        error: error instanceof Error ? error.message : "Fee fetch failed",
      };
    }
  },

  async buildUnsignedTransfer(input): Promise<UnsignedTransfer> {
    const fee = await this.estimateFee(input);
    if (!fee.available || !fee.feeAtomic) {
      throw new Error(fee.error || "Unable to estimate Bitcoin fee");
    }
    const feeAtomic = BigInt(fee.feeAtomic);
    const utxos = await getJson<Utxo[]>(
      `${CFG.rpcUrl}/address/${input.from}/utxo`,
    );
    const confirmed = utxos.filter((u) => u.status?.confirmed !== false);
    let gathered = 0n;
    const selected: Utxo[] = [];
    for (const utxo of confirmed) {
      selected.push(utxo);
      gathered += BigInt(utxo.value);
      if (gathered >= input.amountAtomic + feeAtomic) break;
    }
    if (gathered < input.amountAtomic + feeAtomic) {
      throw new Error("Insufficient confirmed Bitcoin testnet balance");
    }
    const change = gathered - input.amountAtomic - feeAtomic;
    const psbt = new bitcoin.Psbt({ network: NETWORK });
    for (const utxo of selected) {
      const txHex = await (
        await fetchWithTimeout(`${CFG.rpcUrl}/tx/${utxo.txid}/hex`, {
          timeoutMs: 6000,
        })
      ).text();
      psbt.addInput({
        hash: utxo.txid,
        index: utxo.vout,
        nonWitnessUtxo: Buffer.from(txHex.trim(), "hex"),
      });
    }
    psbt.addOutput({
      address: input.to,
      value: input.amountAtomic,
    });
    if (change > 546n) {
      psbt.addOutput({ address: input.from, value: change });
    }
    return {
      unsignedPayload: psbt.toHex(),
      feeAtomic: feeAtomic.toString(),
      feeDisplay: formatAtomic(feeAtomic, 8),
      feeAsset: "BTC",
      metadata: { inputCount: selected.length, change: change.toString() },
    };
  },

  async signAndBroadcast(input): Promise<BroadcastResult> {
    const signed = await mpcProvider.signTransaction({
      signWith: input.from,
      unsignedTransaction: input.unsigned.unsignedPayload,
      type: "TRANSACTION_TYPE_BITCOIN",
    });
    return this.broadcastSigned(signed);
  },

  async broadcastSigned(signedTransaction: string): Promise<BroadcastResult> {
    const res = await fetchWithTimeout(`${CFG.rpcUrl}/tx`, {
      method: "POST",
      timeoutMs: 8000,
      headers: { "content-type": "text/plain" },
      body: signedTransaction,
    });
    const body = await res.text();
    if (!res.ok) throw new Error(body || `Broadcast failed HTTP ${res.status}`);
    return { txHash: body.trim(), source: `${CFG.rpcUrl}/tx` };
  },

  async getConfirmation(txHash: string): Promise<ConfirmationStatus> {
    const source = `${CFG.rpcUrl}/tx/${txHash}/status`;
    try {
      const status = await getJson<{
        confirmed: boolean;
        block_height?: number;
      }>(source);
      let confirmations: number | null = null;
      if (status.confirmed && status.block_height) {
        const tip = Number(
          await (
            await fetchWithTimeout(`${CFG.rpcUrl}/blocks/tip/height`, {
              timeoutMs: 5000,
            })
          ).text(),
        );
        confirmations = tip - status.block_height + 1;
      } else {
        confirmations = 0;
      }
      return {
        found: true,
        confirmations,
        confirmed: Boolean(status.confirmed),
        failed: false,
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
