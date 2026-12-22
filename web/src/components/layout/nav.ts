export type NavItem = {
  href: string;
  label: string;
  group?: string;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", group: "Overview" },
  { href: "/wallet", label: "Embedded Wallet", group: "Overview" },
  { href: "/nexus-wallet", label: "Wallet Apps", group: "Overview" },
  { href: "/nexus-wallet/ibc", label: "IBC Wallet", group: "Overview" },
  { href: "/nexus-wallet/bitcoin", label: "Bitcoin Wallet", group: "Overview" },
  { href: "/nexus-wallet/ethereum", label: "Ethereum Wallet", group: "Overview" },
  { href: "/nexus-wallet/solana", label: "Solana Wallet", group: "Overview" },
  { href: "/nexus-wallet/fiat", label: "Fiat", group: "Overview" },
  { href: "/networks/bitcoin", label: "Bitcoin (BTC)", group: "Blockchain Networks" },
  { href: "/networks/ethereum", label: "Ethereum (ETH)", group: "Blockchain Networks" },
  { href: "/networks/solana", label: "Solana (SOL)", group: "Blockchain Networks" },
  { href: "/networks/cosmos", label: "Cosmos (ATOM)", group: "Blockchain Networks" },
  { href: "/tokens", label: "Token Intelligence", group: "Platform" },
  { href: "/research", label: "Security Research", group: "Platform" },
  { href: "/audits", label: "Atredis Reports", group: "Platform" },
  { href: "/cross-chain", label: "Cross-Chain Analytics", group: "Platform" },
  { href: "/security", label: "Vulnerability Management", group: "Platform" },
  { href: "/search", label: "Search", group: "Platform" },
  { href: "/settings", label: "Settings", group: "System" },
  { href: "/help", label: "Help & Support", group: "System" },
];
