import * as bitcoin from "bitcoinjs-lib";
import { fetchWithTimeout } from "../../http";
import { formatAtomic } from "../amounts";
import { CHAIN_CONFIGS } from "../config";
import { mpcProvider } from "../signer";
import type {
  BalanceResult,
  BroadcastResult,
  ConfirmationStatus,
  FeeEstimate,
  UnsignedTransfer,
  WalletChainAdapter,
} from "./types";

const CFG = CHAIN_CONFIGS.bitcoin;
const NETWORK = bitcoin.networks.bitcoin;

type Utxo = {
  txid: string;
  vout: number;
  value: number;
  status?: { confirmed?: boolean; block_height?: number };
};

export function bitcoinConfirmations(
  tipHeight: number,
  blockHeight: number | undefined,
  confirmed: boolean,
): number {
  if (!confirmed || blockHeight == null || !Number.isFinite(tipHeight)) return 0;
  return Math.max(0, tipHeight - blockHeight + 1);
}

async function tipHeight(): Promise<number> {
  const raw = await (
    await fetchWithTimeout(`${CFG.rpcUrl}/blocks/tip/height`, {
      timeoutMs: 5000,
      revalidate: 0,
      cache: "no-store",
    })
  ).text();
  const height = Number(raw.trim());
  if (!Number.isFinite(height)) throw new Error("Bitcoin tip height unavailable");
  return height;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetchWithTimeout(url, {
    timeoutMs: 6000,
    revalidate: 0,
    cache: "no-store",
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
      const [height, utxos] = await Promise.all([
        tipHeight(),
        getJson<Utxo[]>(`${source}/utxo`),
      ]);
      let confirmed = 0n;
      let pending = 0n;
      let mempool = 0n;
      for (const utxo of utxos) {
        const value = BigInt(utxo.value);
        const confirmations = bitcoinConfirmations(
          height,
          utxo.status?.block_height,
          utxo.status?.confirmed === true,
        );
        if (utxo.status?.confirmed !== true) mempool += value;
        else if (confirmations >= CFG.minConfirmations) confirmed += value;
        else pending += value;
      }
      return {
        available: true,
        chain: "bitcoin",
        network: CFG.network,
        address,
        asset: "BTC",
        atomic: confirmed.toString(),
        display: formatAtomic(confirmed, 8),
        confirmedDisplay: formatAtomic(confirmed, 8),
        pendingDisplay: formatAtomic(pending, 8),
        unconfirmedDisplay: formatAtomic(mempool, 8),
        minConfirmations: CFG.minConfirmations,
        tipHeight: height,
        source: `${source}/utxo`,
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
    const source = "https://mempool.space/api/v1/fees/recommended";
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
    const [height, utxos] = await Promise.all([
      tipHeight(),
      getJson<Utxo[]>(`${CFG.rpcUrl}/address/${input.from}/utxo`),
    ]);
    const confirmed = utxos.filter(
      (u) =>
        bitcoinConfirmations(
          height,
          u.status?.block_height,
          u.status?.confirmed === true,
        ) >= CFG.minConfirmations,
    );
    let gathered = 0n;
    const selected: Utxo[] = [];
    for (const utxo of confirmed) {
      selected.push(utxo);
      gathered += BigInt(utxo.value);
      if (gathered >= input.amountAtomic + feeAtomic) break;
    }
    if (gathered < input.amountAtomic + feeAtomic) {
      throw new Error("Insufficient confirmed Bitcoin balance");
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
        confirmed:
          Boolean(status.confirmed) &&
          confirmations != null &&
          confirmations >= CFG.minConfirmations,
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
