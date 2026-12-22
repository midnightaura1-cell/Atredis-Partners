import type { WalletChain } from "../config";

export type BalanceResult = {
  available: boolean;
  chain: WalletChain;
  network: string;
  address: string;
  asset: string;
  atomic: string | null;
  display: string | null;
  source: string;
  error?: string;
  confirmedDisplay?: string | null;
  unconfirmedDisplay?: string | null;
  pendingDisplay?: string | null;
  minConfirmations?: number;
  tipHeight?: number | null;
};

export type FeeEstimate = {
  available: boolean;
  feeAtomic: string | null;
  feeDisplay: string | null;
  feeAsset: string;
  source: string;
  error?: string;
};

export type UnsignedTransfer = {
  unsignedPayload: string;
  feeAtomic: string;
  feeDisplay: string;
  feeAsset: string;
  metadata: Record<string, unknown>;
};

export type BroadcastResult = {
  txHash: string;
  source: string;
};

export type ConfirmationStatus = {
  found: boolean;
  confirmations: number | null;
  confirmed: boolean;
  failed: boolean;
  source: string;
  error?: string;
};

export interface WalletChainAdapter {
  chain: WalletChain;
  getBalance(address: string): Promise<BalanceResult>;
  estimateFee(input: {
    from: string;
    to: string;
    amountAtomic: bigint;
  }): Promise<FeeEstimate>;
  buildUnsignedTransfer(input: {
    from: string;
    to: string;
    amountAtomic: bigint;
    denom?: string;
    sourceChannel?: string;
  }): Promise<UnsignedTransfer>;
  signAndBroadcast(input: {
    from: string;
    unsigned: UnsignedTransfer;
  }): Promise<BroadcastResult>;
  broadcastSigned(signedTransaction: string): Promise<BroadcastResult>;
  getConfirmation(txHash: string): Promise<ConfirmationStatus>;
}
