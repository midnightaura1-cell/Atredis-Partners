import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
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

const CFG = CHAIN_CONFIGS.solana;

function connection() {
  return new Connection(CFG.rpcUrl, "confirmed");
}

export const solanaWalletAdapter: WalletChainAdapter = {
  chain: "solana",

  async getBalance(address: string): Promise<BalanceResult> {
    try {
      const lamports = await connection().getBalance(new PublicKey(address));
      const atomic = BigInt(lamports);
      return {
        available: true,
        chain: "solana",
        network: CFG.network,
        address,
        asset: "SOL",
        atomic: atomic.toString(),
        display: formatAtomic(atomic, 9),
        source: CFG.rpcUrl,
      };
    } catch (error) {
      return {
        available: false,
        chain: "solana",
        network: CFG.network,
        address,
        asset: "SOL",
        atomic: null,
        display: null,
        source: CFG.rpcUrl,
        error: error instanceof Error ? error.message : "Balance fetch failed",
      };
    }
  },

  async estimateFee(): Promise<FeeEstimate> {
    try {
      const latest = await connection().getLatestBlockhash();
      const fee = await connection().getFeeForMessage(
        new Transaction({
          feePayer: PublicKey.default,
          recentBlockhash: latest.blockhash,
        })
          .add(
            SystemProgram.transfer({
              fromPubkey: PublicKey.default,
              toPubkey: PublicKey.default,
              lamports: 1,
            }),
          )
          .compileMessage(),
      );
      const feeAtomic = BigInt(fee.value ?? 5000);
      return {
        available: true,
        feeAtomic: feeAtomic.toString(),
        feeDisplay: formatAtomic(feeAtomic, 9),
        feeAsset: "SOL",
        source: CFG.rpcUrl,
      };
    } catch (error) {
      return {
        available: false,
        feeAtomic: null,
        feeDisplay: null,
        feeAsset: "SOL",
        source: CFG.rpcUrl,
        error: error instanceof Error ? error.message : "Fee estimate failed",
      };
    }
  },

  async buildUnsignedTransfer(input): Promise<UnsignedTransfer> {
    const conn = connection();
    const from = new PublicKey(input.from);
    const to = new PublicKey(input.to);
    const balance = BigInt(await conn.getBalance(from));
    const fee = await this.estimateFee(input);
    if (!fee.available || !fee.feeAtomic) {
      throw new Error(fee.error || "Unable to estimate Solana fee");
    }
    const feeAtomic = BigInt(fee.feeAtomic);
    if (balance < input.amountAtomic + feeAtomic) {
      throw new Error("Insufficient Solana devnet balance for amount + fee");
    }
    const latest = await conn.getLatestBlockhash();
    const tx = new Transaction({
      feePayer: from,
      recentBlockhash: latest.blockhash,
    }).add(
      SystemProgram.transfer({
        fromPubkey: from,
        toPubkey: to,
        lamports: Number(input.amountAtomic),
      }),
    );
    const serialized = tx.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });
    const bytes = await Promise.resolve(serialized);
    return {
      unsignedPayload: Buffer.from(bytes).toString("hex"),
      feeAtomic: feeAtomic.toString(),
      feeDisplay: formatAtomic(feeAtomic, 9),
      feeAsset: "SOL",
      metadata: {
        recentBlockhash: latest.blockhash,
        lamportsPerSol: LAMPORTS_PER_SOL,
      },
    };
  },

  async signAndBroadcast(input): Promise<BroadcastResult> {
    const signed = await mpcProvider.signTransaction({
      signWith: input.from,
      unsignedTransaction: input.unsigned.unsignedPayload,
      type: "TRANSACTION_TYPE_SOLANA",
    });
    return this.broadcastSigned(signed);
  },

  async broadcastSigned(signedTransaction: string): Promise<BroadcastResult> {
    const raw = Buffer.from(
      signedTransaction.startsWith("0x")
        ? signedTransaction.slice(2)
        : signedTransaction,
      "hex",
    );
    const sig = await connection().sendRawTransaction(raw, {
      skipPreflight: false,
    });
    return { txHash: sig, source: CFG.rpcUrl };
  },

  async getConfirmation(txHash: string): Promise<ConfirmationStatus> {
    try {
      const status = await connection().getSignatureStatus(txHash);
      const confRaw = status.value?.confirmations;
      const conf =
        confRaw == null ? null : typeof confRaw === "bigint" ? Number(confRaw) : confRaw;
      const confirmed =
        status.value?.confirmationStatus === "confirmed" ||
        status.value?.confirmationStatus === "finalized";
      return {
        found: Boolean(status.value),
        confirmations: conf,
        confirmed,
        failed: Boolean(status.value?.err),
        source: CFG.rpcUrl,
      };
    } catch (error) {
      return {
        found: false,
        confirmations: null,
        confirmed: false,
        failed: false,
        source: CFG.rpcUrl,
        error: error instanceof Error ? error.message : "Status fetch failed",
      };
    }
  },
};
