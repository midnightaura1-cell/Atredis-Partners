import type { WalletChain } from "../config";
import { bitcoinWalletAdapter } from "./bitcoin";
import { cosmosWalletAdapter } from "./cosmos";
import { ethereumWalletAdapter } from "./ethereum";
import { solanaWalletAdapter } from "./solana";
import type { WalletChainAdapter } from "./types";

const ADAPTERS: Record<WalletChain, WalletChainAdapter> = {
  bitcoin: bitcoinWalletAdapter,
  ethereum: ethereumWalletAdapter,
  solana: solanaWalletAdapter,
  cosmos: cosmosWalletAdapter,
};

export function getWalletAdapter(chain: WalletChain): WalletChainAdapter {
  const adapter = ADAPTERS[chain];
  if (!adapter) throw new Error(`No wallet adapter for ${chain}`);
  return adapter;
}

export const CHAIN_INTEGRATION_STATUS = {
  bitcoin: {
    balanceRead: "implemented",
    signing: "requires_turnkey",
    broadcast: "implemented",
    tracking: "implemented",
    endToEndVerified: false,
  },
  ethereum: {
    balanceRead: "implemented",
    signing: "requires_turnkey",
    broadcast: "implemented",
    tracking: "implemented",
    endToEndVerified: false,
  },
  solana: {
    balanceRead: "implemented",
    signing: "requires_turnkey",
    broadcast: "implemented",
    tracking: "implemented",
    endToEndVerified: false,
  },
  cosmos: {
    balanceRead: "implemented",
    signing: "not_verified",
    broadcast: "not_verified",
    tracking: "implemented",
    endToEndVerified: false,
  },
} as const;
