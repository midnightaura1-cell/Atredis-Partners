/**
 * Wallet network policy.
 * Mainnet transfers stay disabled until provider configuration and security review.
 */
export const MAINNET_TRANSFERS_ENABLED = false;
export const WALLET_NETWORK_MODE = "testnet" as const;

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
  /** Atomic-unit withdrawal cap while on testnet. */
  maxSendAtomic: bigint;
  dailySendLimitAtomic: bigint;
};

export const CHAIN_CONFIGS: Record<WalletChain, ChainNetworkConfig> = {
  bitcoin: {
    chain: "bitcoin",
    network: "bitcoin-testnet",
    displayName: "Bitcoin Testnet",
    nativeAsset: "BTC",
    decimals: 8,
    testnet: true,
    rpcUrl: "https://blockstream.info/testnet/api",
    explorerTxUrl: (hash) => `https://blockstream.info/testnet/tx/${hash}`,
    minConfirmations: 1,
    maxSendAtomic: 100_000_000n, // 1 tBTC
    dailySendLimitAtomic: 200_000_000n,
  },
  ethereum: {
    chain: "ethereum",
    network: "ethereum-sepolia",
    displayName: "Ethereum Sepolia",
    nativeAsset: "ETH",
    decimals: 18,
    testnet: true,
    rpcUrl:
      process.env.ETH_SEPOLIA_RPC_URL?.trim() ||
      "https://ethereum-sepolia-rpc.publicnode.com",
    explorerTxUrl: (hash) => `https://sepolia.etherscan.io/tx/${hash}`,
    minConfirmations: 1,
    maxSendAtomic: 10n ** 18n, // 1 Sepolia ETH
    dailySendLimitAtomic: 2n * 10n ** 18n,
  },
  solana: {
    chain: "solana",
    network: "solana-devnet",
    displayName: "Solana Devnet",
    nativeAsset: "SOL",
    decimals: 9,
    testnet: true,
    rpcUrl:
      process.env.SOLANA_DEVNET_RPC_URL?.trim() ||
      "https://api.devnet.solana.com",
    explorerTxUrl: (hash) =>
      `https://explorer.solana.com/tx/${hash}?cluster=devnet`,
    minConfirmations: 1,
    maxSendAtomic: 5n * 10n ** 9n, // 5 SOL
    dailySendLimitAtomic: 10n * 10n ** 9n,
  },
  cosmos: {
    chain: "cosmos",
    network: "cosmoshub-theta-testnet",
    displayName: "Cosmos Hub Theta Testnet",
    nativeAsset: "ATOM",
    decimals: 6,
    testnet: true,
    rpcUrl:
      process.env.COSMOS_THETA_REST?.trim() ||
      "https://cosmos-testnet-api.polkachu.com",
    explorerTxUrl: (hash) =>
      `https://explorer.theta-testnet.polypore.xyz/transactions/${hash}`,
    minConfirmations: 1,
    maxSendAtomic: 10_000_000n, // 10 ATOM
    dailySendLimitAtomic: 20_000_000n,
  },
};

export const TURNKEY_ACCOUNTS = [
  {
    chain: "bitcoin" as const,
    curve: "CURVE_SECP256K1",
    path: "m/84'/1'/0'/0/0",
    addressFormat: "ADDRESS_FORMAT_BITCOIN_TESTNET_P2WPKH",
  },
  {
    chain: "ethereum" as const,
    curve: "CURVE_SECP256K1",
    path: "m/44'/60'/0'/0/0",
    addressFormat: "ADDRESS_FORMAT_ETHEREUM",
  },
  {
    chain: "solana" as const,
    curve: "CURVE_ED25519",
    path: "m/44'/501'/0'/0'",
    addressFormat: "ADDRESS_FORMAT_SOLANA",
  },
  {
    chain: "cosmos" as const,
    curve: "CURVE_SECP256K1",
    path: "m/44'/118'/0'/0/0",
    addressFormat: "ADDRESS_FORMAT_COSMOS",
  },
];

export function assertTestnetOnly(chain: WalletChain, network: string): void {
  const cfg = CHAIN_CONFIGS[chain];
  if (!cfg) throw new Error("Unknown chain");
  if (cfg.network !== network) {
    throw new Error("Network mismatch for chain adapter");
  }
  if (!MAINNET_TRANSFERS_ENABLED && !cfg.testnet) {
    throw new Error("Mainnet transfers are disabled");
  }
  if (!MAINNET_TRANSFERS_ENABLED && network.includes("mainnet")) {
    throw new Error("Mainnet transfers are disabled");
  }
}

export function turnkeyConfigured(): boolean {
  return Boolean(
    process.env.TURNKEY_ORGANIZATION_ID?.trim() &&
      process.env.TURNKEY_API_PUBLIC_KEY?.trim() &&
      process.env.TURNKEY_API_PRIVATE_KEY?.trim(),
  );
}

/** Public IDs required by @turnkey/react-wallet-kit Auth Proxy. Values are not secrets. */
export function turnkeyKitPublicConfig(): {
  organizationId: string | null;
  authProxyConfigId: string | null;
  kitReady: boolean;
} {
  const organizationId = process.env.TURNKEY_ORGANIZATION_ID?.trim() || null;
  const authProxyConfigId =
    process.env.TURNKEY_AUTH_PROXY_CONFIG_ID?.trim() || null;
  return {
    organizationId,
    authProxyConfigId,
    kitReady: Boolean(organizationId && authProxyConfigId),
  };
}
