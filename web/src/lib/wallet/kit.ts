/**
 * Turnkey React Wallet Kit helpers.
 * Maps live kit accounts to Nexus testnet chains. Never invents addresses.
 */
import {
  CHAIN_CONFIGS,
  MAINNET_TRANSFERS_ENABLED,
  assertTestnetOnly,
  type WalletChain,
} from "./config";
import { validateAddress } from "./address";
import { formatAtomic, parseDecimalToAtomic } from "./amounts";
import { getWalletAdapter } from "./chains";
import { fetchMarketQuotes } from "../markets";
import { transactionTypeForChain } from "./kit-accounts";

export {
  KIT_CREATE_ACCOUNTS,
  KIT_WALLET_NAME,
  chainFromAddressFormat,
  isMainnetBitcoinFormat,
  missingKitAccounts,
  transactionTypeForChain,
} from "./kit-accounts";

export async function liveBalancesForAccounts(
  accounts: Array<{ chain: WalletChain; address: string }>,
) {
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
          display: null as string | null,
          usd: null as number | null,
          error: "No Turnkey account for this chain yet",
        };
      }
      validateAddress(chain, account.address);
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
        display: bal.display,
        usd,
        error: bal.error,
        source: bal.source,
      };
    }),
  );

  const priced = balances.filter((b) => b.address && b.available && b.usd != null);
  const withAddress = balances.filter((b) => b.address);
  const totalUsd =
    priced.length > 0 && priced.length === withAddress.length
      ? priced.reduce((sum, b) => sum + (b.usd ?? 0), 0)
      : null;

  return {
    networkMode: "testnet" as const,
    mainnetTransfersEnabled: MAINNET_TRANSFERS_ENABLED,
    balances,
    totalUsd,
    marketsAvailable: markets.available,
    disclaimer:
      "Balances come only from Turnkey wallet accounts and live testnet RPCs. Nothing is fabricated. Mainnet transfers remain disabled.",
  };
}

export async function prepareKitTransfer(input: {
  chain: WalletChain;
  from: string;
  to: string;
  amount: string;
}) {
  if (MAINNET_TRANSFERS_ENABLED) {
    throw new Error("Unexpected mainnet enablement");
  }
  if (input.chain === "cosmos") {
    throw new Error(
      "Cosmos transfers are not end-to-end verified yet and remain disabled.",
    );
  }
  const cfg = CHAIN_CONFIGS[input.chain];
  assertTestnetOnly(input.chain, cfg.network);
  validateAddress(input.chain, input.from);
  validateAddress(input.chain, input.to);
  if (input.from.trim() === input.to.trim()) {
    throw new Error("Recipient cannot be the sender address");
  }
  const amountAtomic = parseDecimalToAtomic(input.amount, cfg.decimals);
  if (amountAtomic > cfg.maxSendAtomic) {
    throw new Error("Amount exceeds per-transaction withdrawal limit");
  }

  const adapter = getWalletAdapter(input.chain);
  const balance = await adapter.getBalance(input.from.trim());
  if (!balance.available || balance.atomic == null) {
    throw new Error(balance.error || "Unable to read live balance");
  }
  const unsigned = await adapter.buildUnsignedTransfer({
    from: input.from.trim(),
    to: input.to.trim(),
    amountAtomic,
  });
  if (BigInt(balance.atomic) < amountAtomic + BigInt(unsigned.feeAtomic)) {
    throw new Error("Insufficient balance for amount + network fee");
  }

  return {
    chain: input.chain,
    network: cfg.network,
    asset: cfg.nativeAsset,
    from: input.from.trim(),
    to: input.to.trim(),
    amountDisplay: formatAtomic(amountAtomic, cfg.decimals),
    feeDisplay: unsigned.feeDisplay,
    feeAsset: unsigned.feeAsset,
    unsignedPayload: unsigned.unsignedPayload,
    transactionType: transactionTypeForChain(input.chain),
    rpcUrl: cfg.rpcUrl,
  };
}

export async function broadcastKitSigned(input: {
  chain: WalletChain;
  signedTransaction: string;
}) {
  if (MAINNET_TRANSFERS_ENABLED) {
    throw new Error("Unexpected mainnet enablement");
  }
  if (input.chain === "cosmos") {
    throw new Error(
      "Cosmos transfers are not end-to-end verified yet and remain disabled.",
    );
  }
  const cfg = CHAIN_CONFIGS[input.chain];
  assertTestnetOnly(input.chain, cfg.network);
  const signed = input.signedTransaction.trim();
  if (!signed) throw new Error("Signed transaction is required");
  return getWalletAdapter(input.chain).broadcastSigned(signed);
}
