/**
 * Wallet network policy.
 * Wallet reads and transfers use mainnet public endpoints.
 * Cosmos sends stay disabled until bank/IBC signing is end-to-end verified.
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
    minConfirmations: 1,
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

export const TURNKEY_ACCOUNTS = [
  {
    chain: "bitcoin" as const,
    curve: "CURVE_SECP256K1",
    path: "m/84'/0'/0'/0/0",
    addressFormat: "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH",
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
