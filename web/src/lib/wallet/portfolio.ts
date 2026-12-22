import { sql } from "../db";
import { fetchMarketQuotes } from "../markets";
import {
  CHAIN_CONFIGS,
  type WalletChain,
  walletSignerReady,
} from "./config";
import { validateAddress } from "./address";
import { getWalletAdapter, CHAIN_INTEGRATION_STATUS } from "./chains";
import { fetchHubBalances } from "./ibc";

export async function listUserAccounts(userId: string) {
  const rows = await sql<{
    chain: WalletChain;
    network: string;
    address: string;
  }>(
    `select chain, network, address from wallet_accounts where user_id = $1 order by chain`,
    [userId],
  );
  return rows.filter((row) => {
    const cfg = CHAIN_CONFIGS[row.chain];
    if (!cfg || row.network !== cfg.network) return false;
    try {
      validateAddress(row.chain, row.address);
      return true;
    } catch {
      return false;
    }
  });
}

export async function hasCurrentNetworkAccounts(userId: string): Promise<boolean> {
  const accounts = await listUserAccounts(userId);
  return (Object.keys(CHAIN_CONFIGS) as WalletChain[]).every((chain) =>
    accounts.some((account) => account.chain === chain),
  );
}

export async function buildPortfolio(user: {
  id: string;
  wallet_status: string;
  wallet_error: string | null;
}) {
  const accounts = await listUserAccounts(user.id);
  const markets = await fetchMarketQuotes();
  const priceBySymbol = new Map(
    markets.quotes.map((q) => [q.symbol.toUpperCase(), q.priceUsd]),
  );

  const balances = await Promise.all(
    (Object.keys(CHAIN_CONFIGS) as WalletChain[]).map(async (chain) => {
      const cfg = CHAIN_CONFIGS[chain];
      const account = accounts.find((a) => a.chain === chain);
      if (!account) {
        return {
          chain,
          network: cfg.network,
          asset: cfg.nativeAsset,
          address: null as string | null,
          available: false,
          atomic: null as string | null,
          display: null as string | null,
          usd: null as number | null,
          error:
            user.wallet_status === "provisioned"
              ? "No provisioned address for this chain"
              : user.wallet_error ||
                "Wallet not provisioned",
          integration: CHAIN_INTEGRATION_STATUS[chain],
        };
      }
      const bal = await getWalletAdapter(chain).getBalance(account.address);
      const price = priceBySymbol.get(cfg.nativeAsset) ?? null;
      const usd =
        bal.available && bal.display != null && price != null
          ? Number(bal.display) * price
          : null;
      return {
        chain,
        network: cfg.network,
        asset: cfg.nativeAsset,
        address: account.address,
        available: bal.available,
        atomic: bal.atomic,
        display: bal.display,
        usd,
        error: bal.error,
        source: bal.source,
        confirmedDisplay: bal.confirmedDisplay ?? null,
        pendingDisplay: bal.pendingDisplay ?? null,
        unconfirmedDisplay: bal.unconfirmedDisplay ?? null,
        minConfirmations: bal.minConfirmations ?? null,
        tipHeight: bal.tipHeight ?? null,
        integration: CHAIN_INTEGRATION_STATUS[chain],
      };
    }),
  );

  const cosmosAccount = accounts.find((account) => account.chain === "cosmos");
  const hubTokens = cosmosAccount
    ? await fetchHubBalances(cosmosAccount.address)
    : {
        available: false,
        tokens: [],
        source: CHAIN_CONFIGS.cosmos.rpcUrl,
        error:
          user.wallet_status === "provisioned"
            ? "No provisioned Cosmos address"
            : "Wallet not provisioned",
      };

  const priced = balances.filter((b) => b.address && b.available && b.usd != null);
  const totalUsd =
    priced.length > 0 && priced.length === balances.filter((b) => b.address).length
      ? priced.reduce((sum, b) => sum + (b.usd ?? 0), 0)
      : null;

  return {
    networkMode: "mainnet",
    mainnetTransfersEnabled: true,
    providerConfigured: walletSignerReady(),
    walletStatus: user.wallet_status,
    walletError: user.wallet_error,
    balances,
    hubTokens,
    totalUsd,
    marketsAvailable: markets.available,
    disclaimer:
      "Balances and addresses come only from Nexus wallet accounts and live mainnet RPCs. Nothing is fabricated.",
  };
}
