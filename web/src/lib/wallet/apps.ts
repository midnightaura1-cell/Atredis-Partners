export type WalletAppChain = "bitcoin" | "ethereum" | "solana" | "cosmos";

export type WalletAppDefinition = {
  slug: "ibc" | "bitcoin" | "ethereum" | "solana";
  chain: WalletAppChain;
  name: string;
  shortName: string;
  description: string;
  href: string;
  manifest: string;
};

export const WALLET_APPS: WalletAppDefinition[] = [
  {
    slug: "ibc",
    chain: "cosmos",
    name: "Nexus IBC Wallet",
    shortName: "IBC Wallet",
    description: "Cosmos Hub and IBC wallet connected to Nexus",
    href: "/nexus-wallet/ibc",
    manifest: "/nexus-wallet-ibc.webmanifest",
  },
  {
    slug: "bitcoin",
    chain: "bitcoin",
    name: "Nexus Bitcoin Wallet",
    shortName: "Bitcoin Wallet",
    description: "Bitcoin wallet connected to Nexus",
    href: "/nexus-wallet/bitcoin",
    manifest: "/nexus-wallet-bitcoin.webmanifest",
  },
  {
    slug: "ethereum",
    chain: "ethereum",
    name: "Nexus Ethereum Wallet",
    shortName: "Ethereum Wallet",
    description: "Ethereum wallet connected to Nexus",
    href: "/nexus-wallet/ethereum",
    manifest: "/nexus-wallet-ethereum.webmanifest",
  },
  {
    slug: "solana",
    chain: "solana",
    name: "Nexus Solana Wallet",
    shortName: "Solana Wallet",
    description: "Solana wallet connected to Nexus",
    href: "/nexus-wallet/solana",
    manifest: "/nexus-wallet-solana.webmanifest",
  },
];

export function walletAppBySlug(slug: string): WalletAppDefinition | undefined {
  return WALLET_APPS.find((app) => app.slug === slug);
}
