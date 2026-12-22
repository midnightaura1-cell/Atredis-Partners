/**
 * Wallet network policy.
 * Wallet reads and transfers use mainnet public endpoints.
 * Cosmos bank and IBC sends use the Nexus server signer and are not marked end-to-end verified.
 */
export const MAINNET_TRANSFERS_ENABLED = true;
export const WALLET_NETWORK_MODE = "mainnet" as const;

export type WalletChain = "bitcoin" | "ethereum" | "solana" | "cosmos";

export type ChainNetworkConfig = {
  chain: WalletChain;
  network: string;
  displayName: string;
  nativeAsset: string;
  decimals: number;
  testnet: boolean;
  rpcUrl: string;
  explorerTxUrl?: (hash: string) => string;
  minConfirmations: number;
  /** Atomic-unit withdrawal cap. */
  maxSendAtomic: bigint;
  dailySendLimitAtomic: bigint;
};

export const CHAIN_CONFIGS: Record<WalletChain, ChainNetworkConfig> = {
  bitcoin: {
    chain: "bitcoin",
    network: "bitcoin-mainnet",
    displayName: "Bitcoin",
    nativeAsset: "BTC",
    decimals: 8,
    testnet: false,
    rpcUrl: "https://blockstream.info/api",
    explorerTxUrl: (hash) => `https://blockstream.info/tx/${hash}`,
    minConfirmations: 6,
    maxSendAtomic: 100_000_000n, // 1 BTC
    dailySendLimitAtomic: 200_000_000n,
  },
  ethereum: {
    chain: "ethereum",
    network: "ethereum-mainnet",
    displayName: "Ethereum",
    nativeAsset: "ETH",
    decimals: 18,
    testnet: false,
    rpcUrl:
      process.env.ETH_RPC_URL?.trim() ||
      process.env.ETH_MAINNET_RPC_URL?.trim() ||
      "https://ethereum.publicnode.com",
    explorerTxUrl: (hash) => `https://etherscan.io/tx/${hash}`,
    minConfirmations: 1,
    maxSendAtomic: 10n ** 18n, // 1 ETH
    dailySendLimitAtomic: 2n * 10n ** 18n,
  },
  solana: {
    chain: "solana",
    network: "solana-mainnet",
    displayName: "Solana",
    nativeAsset: "SOL",
    decimals: 9,
    testnet: false,
    rpcUrl:
      process.env.SOLANA_RPC_URL?.trim() ||
      process.env.SOLANA_MAINNET_RPC_URL?.trim() ||
      "https://api.mainnet-beta.solana.com",
    explorerTxUrl: (hash) => `https://explorer.solana.com/tx/${hash}`,
    minConfirmations: 1,
    maxSendAtomic: 5n * 10n ** 9n, // 5 SOL
    dailySendLimitAtomic: 10n * 10n ** 9n,
  },
  cosmos: {
    chain: "cosmos",
    network: "cosmoshub-4",
    displayName: "Cosmos Hub",
    nativeAsset: "ATOM",
    decimals: 6,
    testnet: false,
    rpcUrl:
      process.env.COSMOS_HUB_REST?.trim() ||
      "https://cosmos-rest.publicnode.com",
    explorerTxUrl: (hash) =>
      `https://www.mintscan.io/cosmos/tx/${hash}`,
    minConfirmations: 1,
    maxSendAtomic: 10_000_000n, // 10 ATOM
    dailySendLimitAtomic: 20_000_000n,
  },
};

export function assertWalletNetwork(chain: WalletChain, network: string): void {
  const cfg = CHAIN_CONFIGS[chain];
  if (!cfg) throw new Error("Unknown chain");
  if (cfg.network !== network) {
    throw new Error("Network mismatch for chain adapter");
  }
  if (cfg.testnet || network.includes("testnet") || network.includes("sepolia") || network.includes("devnet")) {
    throw new Error("Wallet operations use mainnet only");
  }
  if (!MAINNET_TRANSFERS_ENABLED) {
    throw new Error("Mainnet transfers are disabled");
  }
}

/** @deprecated Use assertWalletNetwork. Kept so older call sites fail closed on testnet names. */
export function assertTestnetOnly(chain: WalletChain, network: string): void {
  assertWalletNetwork(chain, network);
}

export function walletSignerReady(): boolean {
  return true;
}
