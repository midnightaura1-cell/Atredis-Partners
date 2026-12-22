import {
  createPublicClient,
  http,
  parseGwei,
  type Hex,
  serializeTransaction,
} from "viem";
import { sepolia } from "viem/chains";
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

const CFG = CHAIN_CONFIGS.ethereum;

function client() {
  return createPublicClient({
    chain: sepolia,
    transport: http(CFG.rpcUrl),
  });
}

export const ethereumWalletAdapter: WalletChainAdapter = {
  chain: "ethereum",

  async getBalance(address: string): Promise<BalanceResult> {
    try {
      const bal = await client().getBalance({
        address: address as Hex,
      });
      return {
        available: true,
        chain: "ethereum",
        network: CFG.network,
        address,
        asset: "ETH",
        atomic: bal.toString(),
        display: formatAtomic(bal, 18),
        source: CFG.rpcUrl,
      };
    } catch (error) {
      return {
        available: false,
        chain: "ethereum",
        network: CFG.network,
        address,
        asset: "ETH",
        atomic: null,
        display: null,
        source: CFG.rpcUrl,
        error: error instanceof Error ? error.message : "Balance fetch failed",
      };
    }
  },

  async estimateFee(input): Promise<FeeEstimate> {
    try {
      const c = client();
      const gas = await c.estimateGas({
        account: input.from as Hex,
        to: input.to as Hex,
        value: input.amountAtomic,
      });
      const fees = await c.estimateFeesPerGas();
      const maxFee = fees.maxFeePerGas ?? parseGwei("20");
      const feeAtomic = gas * maxFee;
      return {
        available: true,
        feeAtomic: feeAtomic.toString(),
        feeDisplay: formatAtomic(feeAtomic, 18),
        feeAsset: "ETH",
        source: CFG.rpcUrl,
      };
    } catch (error) {
      return {
        available: false,
        feeAtomic: null,
        feeDisplay: null,
        feeAsset: "ETH",
        source: CFG.rpcUrl,
        error: error instanceof Error ? error.message : "Fee estimate failed",
      };
    }
  },

  async buildUnsignedTransfer(input): Promise<UnsignedTransfer> {
    const c = client();
    const [nonce, gas, fees, balance] = await Promise.all([
      c.getTransactionCount({ address: input.from as Hex }),
      c.estimateGas({
        account: input.from as Hex,
        to: input.to as Hex,
        value: input.amountAtomic,
      }),
      c.estimateFeesPerGas(),
      c.getBalance({ address: input.from as Hex }),
    ]);
    const maxFeePerGas = fees.maxFeePerGas ?? parseGwei("20");
    const maxPriorityFeePerGas = fees.maxPriorityFeePerGas ?? parseGwei("1");
    const feeAtomic = gas * maxFeePerGas;
    if (balance < input.amountAtomic + feeAtomic) {
      throw new Error("Insufficient Sepolia ETH balance for amount + fee");
    }
    const unsigned = serializeTransaction({
      chainId: sepolia.id,
      type: "eip1559",
      nonce,
      to: input.to as Hex,
      value: input.amountAtomic,
      gas,
      maxFeePerGas,
      maxPriorityFeePerGas,
    });
    return {
      unsignedPayload: unsigned.slice(2),
      feeAtomic: feeAtomic.toString(),
      feeDisplay: formatAtomic(feeAtomic, 18),
      feeAsset: "ETH",
      metadata: { nonce, gas: gas.toString(), chainId: sepolia.id },
    };
  },

  async signAndBroadcast(input): Promise<BroadcastResult> {
    const signed = await mpcProvider.signTransaction({
      signWith: input.from,
      unsignedTransaction: input.unsigned.unsignedPayload,
      type: "TRANSACTION_TYPE_ETHEREUM",
    });
    return this.broadcastSigned(signed);
  },

  async broadcastSigned(signedTransaction: string): Promise<BroadcastResult> {
    const hash = await client().sendRawTransaction({
      serializedTransaction: (signedTransaction.startsWith("0x")
        ? signedTransaction
        : `0x${signedTransaction}`) as Hex,
    });
    return { txHash: hash, source: CFG.rpcUrl };
  },

  async getConfirmation(txHash: string): Promise<ConfirmationStatus> {
    try {
      const receipt = await client().getTransactionReceipt({
        hash: txHash as Hex,
      });
      const tip = await client().getBlockNumber();
      const confirmations = Number(tip - receipt.blockNumber + 1n);
      return {
        found: true,
        confirmations,
        confirmed: receipt.status === "success" && confirmations >= 1,
        failed: receipt.status !== "success",
        source: CFG.rpcUrl,
      };
    } catch {
      return {
        found: false,
        confirmations: null,
        confirmed: false,
        failed: false,
        source: CFG.rpcUrl,
      };
    }
  },
};
