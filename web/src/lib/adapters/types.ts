/** Shared adapter contracts. Each chain keeps its own consensus model. */

export type ChainId = "bitcoin" | "ethereum" | "solana" | "cosmos";

export type ConsensusModel =
  | "proof-of-work-utxo"
  | "proof-of-stake-account-evm"
  | "proof-of-stake-solana-runtime"
  | "cometbft-cosmos-sdk";

export interface AdapterResult<T> {
  available: boolean;
  chainId: ChainId;
  source: string;
  fetchedAt: string;
  consensusModel: ConsensusModel;
  data?: T;
  error?: string;
}

export interface BitcoinSummary {
  tipHeight: number;
  tipHash: string;
  difficulty?: number;
  mempoolTxCount?: number;
  mempoolVsize?: number;
}

export interface EthereumSummary {
  latestBlock: number;
  latestBlockHash: string;
  gasPriceWei?: string;
  chainIdHex?: string;
}

export interface SolanaSummary {
  absoluteSlot: number;
  transactionCount?: number;
  epoch?: number;
  blockHeight?: number;
}

export interface CosmosChainSummary {
  chainId: string;
  latestBlockHeight: number;
  latestBlockTime?: string;
  monikerHint?: string;
}

export interface CosmosHubBundle {
  hub: CosmosChainSummary;
  connectedEndpoints: Array<{
    name: string;
    chainIdHint: string;
    available: boolean;
    latestBlockHeight?: number;
    error?: string;
  }>;
}

export interface MarketQuote {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  change24h: number | null;
  marketCapUsd: number | null;
  available: boolean;
  source: string;
  error?: string;
}

export interface NetworkCardView {
  chainId: ChainId;
  label: string;
  ticker: string;
  available: boolean;
  priceUsd: number | null;
  change24h: number | null;
  primaryMetricLabel: string;
  primaryMetricValue: string | null;
  secondaryMetricLabel: string;
  secondaryMetricValue: string | null;
  status: "online" | "degraded" | "unavailable";
  source: string;
  error?: string;
  consensusModel: ConsensusModel;
}
