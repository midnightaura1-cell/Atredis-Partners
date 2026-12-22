import { sql } from "../db";
import { fetchMarketQuotes } from "../markets";
import { CHAIN_CONFIGS, type WalletChain, turnkeyConfigured } from "./config";
import { getWalletAdapter, CHAIN_INTEGRATION_STATUS } from "./chains";
import type { WalletUser } from "./auth";

export async function listUserAccounts(userId: string) {
  return sql<{
    chain: WalletChain;
    network: string;
    address: string;
  }>(
    `select chain, network, address from wallet_accounts where user_id = $1 order by chain`,
    [userId],
  );
}

export async function buildPortfolio(user: WalletUser) {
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
                "Wallet not provisioned — Turnkey MPC credentials required",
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
        integration: CHAIN_INTEGRATION_STATUS[chain],
      };
    }),
  );

  const priced = balances.filter((b) => b.address && b.available && b.usd != null);
  const totalUsd =
    priced.length > 0 && priced.length === balances.filter((b) => b.address).length
      ? priced.reduce((sum, b) => sum + (b.usd ?? 0), 0)
      : null;

  return {
    networkMode: "testnet",
    mainnetTransfersEnabled: false,
    providerConfigured: turnkeyConfigured(),
    walletStatus: user.wallet_status,
    walletError: user.wallet_error,
    balances,
    totalUsd,
    marketsAvailable: markets.available,
    disclaimer:
      "Balances and addresses come only from Turnkey-provisioned accounts and live testnet RPCs. Nothing is fabricated. Mainnet transfers remain disabled.",
  };
}
