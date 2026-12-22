/**
 * Fiat buy checkout via the WalletConnect Meld widget URL.
 * Coinbase Onramp needs a session token this app does not have, so checkout
 * uses the Meld widget URL instead. A checkout is not a fill.
 */
import { fetchWithTimeout } from "../http";
import type { WalletUser } from "./auth";
import { CHAIN_CONFIGS, type WalletChain } from "./config";

const WIDGET_URL = "https://rpc.walletconnect.org/v1/onramp/widget-url";
/** Reown's published localhost project ID. Docs say it works only on localhost. */
const LOCALHOST_PROJECT_ID = "b56e18d47c72ab683b10814fe9495694";
const MELD_HOST = "meldcrypto.com";

const ONRAMP_ASSET: Record<WalletChain, string> = {
  bitcoin: "BTC",
  ethereum: "ETH",
  solana: "SOL",
  cosmos: "ATOM",
};

export type OnrampCheckout = {
  available: boolean;
  chain: WalletChain;
  address: string | null;
  checkoutUrl: string | null;
  source: string;
  note: string;
  error?: string;
};

export function onrampAssetCode(chain: WalletChain): string {
  return ONRAMP_ASSET[chain];
}

export function onrampProjectId(): string {
  const configured =
    process.env.REOWN_PROJECT_ID?.trim() ||
    process.env.WALLETCONNECT_PROJECT_ID?.trim() ||
    "";
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production") return LOCALHOST_PROJECT_ID;
  return "";
}

export function meldCheckoutUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || parsed.hostname !== MELD_HOST) return null;
    if (!parsed.searchParams.get("wt")) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function widgetPageMatches(
  html: string,
  address: string,
  asset: string,
): boolean {
  if (!html || !address || !asset) return false;
  if (/link is no longer supported/i.test(html)) return false;
  const addressNeedle = `walletAddress\\":\\"${address}\\"`;
  const assetNeedle = `destinationCurrencyCode\\":\\"${asset}\\"`;
  return html.includes(addressNeedle) && html.includes(assetNeedle);
}

export type OnrampStatus = {
  ready: boolean;
  chain: WalletChain;
  note: string;
  error?: string;
};

export async function fiatCheckoutStatus(input: {
  user: WalletUser;
  chain: WalletChain;
}): Promise<OnrampStatus> {
  if (!onrampProjectId()) {
    return {
      ready: false,
      chain: input.chain,
      note: "Fiat checkout stays closed until a WalletConnect project ID is configured.",
      error: "REOWN_PROJECT_ID is not configured",
    };
  }
  const { listUserAccounts } = await import("./portfolio");
  const accounts = await listUserAccounts(input.user.id);
  const account = accounts.find((row) => row.chain === input.chain);
  if (!account) {
    return {
      ready: false,
      chain: input.chain,
      note: "Fiat checkout needs a provisioned wallet address.",
      error: "No provisioned address for this chain",
    };
  }
  const checkout = await createFiatCheckout({
    user: input.user,
    chain: input.chain,
    fiatAmount: "25",
  });
  if (!checkout.available) {
    return {
      ready: false,
      chain: input.chain,
      note: checkout.note,
      error: checkout.error || "Fiat checkout unavailable",
    };
  }
  return {
    ready: true,
    chain: input.chain,
    note: "Buy with fiat opens a Meld checkout with this wallet address filled in. The balance changes only after the chain shows the deposit.",
  };
}

export async function createFiatCheckout(input: {
  user: WalletUser;
  chain: WalletChain;
  fiatAmount: string;
}): Promise<OnrampCheckout> {
  const amount = Number(input.fiatAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount must be a positive number");
  }
  const asset = onrampAssetCode(input.chain);
  const source = WIDGET_URL;
  const { listUserAccounts } = await import("./portfolio");
  const accounts = await listUserAccounts(input.user.id);
  const account = accounts.find((row) => row.chain === input.chain);
  if (!account) {
    return {
      available: false,
      chain: input.chain,
      address: null,
      checkoutUrl: null,
      source,
      note: "Fiat checkout needs a provisioned wallet address.",
      error: "No provisioned address for this chain",
    };
  }
  const id = onrampProjectId();
  if (!id) {
    return {
      available: false,
      chain: input.chain,
      address: account.address,
      checkoutUrl: null,
      source,
      note: "Fiat checkout stays closed until a WalletConnect project ID is configured.",
      error: "REOWN_PROJECT_ID is not configured",
    };
  }

  const url = `${WIDGET_URL}?projectId=${encodeURIComponent(id)}&new_meld_api=true`;
  const res = await fetchWithTimeout(url, {
    method: "POST",
    timeoutMs: 8000,
    revalidate: 0,
    cache: "no-store",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      projectId: id,
      destinationCurrencyCode: asset,
      walletAddress: account.address,
      externalCustomerId: input.user.id.slice(0, 49),
      sourceAmount: amount,
      sourceCurrencyCode: "USD",
      countryCode: "US",
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    return {
      available: false,
      chain: input.chain,
      address: account.address,
      checkoutUrl: null,
      source: url,
      note: "The fiat provider did not create a checkout.",
      error: text || `Onramp request failed HTTP ${res.status}`,
    };
  }
  let parsed: { url?: string } = {};
  try {
    parsed = JSON.parse(text) as { url?: string };
  } catch {
    parsed = {};
  }
  const checkoutUrl = parsed.url ? meldCheckoutUrl(parsed.url) : null;
  if (!checkoutUrl) {
    return {
      available: false,
      chain: input.chain,
      address: account.address,
      checkoutUrl: null,
      source: url,
      note: "The fiat provider returned no checkout URL.",
      error: "Checkout URL unavailable",
    };
  }

  const page = await fetchWithTimeout(checkoutUrl, {
    method: "GET",
    timeoutMs: 15000,
    revalidate: 0,
    cache: "no-store",
    headers: { accept: "text/html" },
  });
  const html = await page.text();
  if (!page.ok || !widgetPageMatches(html, account.address, asset)) {
    return {
      available: false,
      chain: input.chain,
      address: account.address,
      checkoutUrl: null,
      source: url,
      note: "The fiat checkout did not open with this wallet address.",
      error: "Checkout page did not include the wallet address",
    };
  }

  return {
    available: true,
    chain: input.chain,
    address: account.address,
    checkoutUrl,
    source: url,
    note: `Checkout opens Meld for ${CHAIN_CONFIGS[input.chain].nativeAsset} with this wallet address filled in. The wallet balance changes only after the chain shows the deposit.`,
  };
}
