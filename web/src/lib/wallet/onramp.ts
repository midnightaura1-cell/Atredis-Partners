/**
 * Fiat buy checkout.
 * Bitcoin, Ethereum, and Solana open the normal Stripe Link buy page.
 * That page does not prefill the wallet address, so the wallet shows the
 * address to paste when Link asks for it. Cosmos stays on the Meld widget
 * because Stripe does not offer ATOM. A checkout is not a fill.
 */
import { fetchWithTimeout } from "../http";
import type { WalletUser } from "./auth";
import { CHAIN_CONFIGS, type WalletChain } from "./config";

const WIDGET_URL = "https://rpc.walletconnect.org/v1/onramp/widget-url";
const STRIPE_BUY_URL = "https://crypto.link.com/";
/** Reown's published localhost project ID. Docs say it works only on localhost. */
const LOCALHOST_PROJECT_ID = "b56e18d47c72ab683b10814fe9495694";
const MELD_HOST = "meldcrypto.com";
const STRIPE_HOST = "crypto.link.com";

const ONRAMP_ASSET: Record<WalletChain, string> = {
  bitcoin: "BTC",
  ethereum: "ETH",
  solana: "SOL",
  cosmos: "ATOM",
};

const STRIPE_ROUTE: Partial<
  Record<WalletChain, { currency: string; network: string }>
> = {
  bitcoin: { currency: "btc", network: "bitcoin" },
  ethereum: { currency: "eth", network: "ethereum" },
  solana: { currency: "sol", network: "solana" },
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

export function stripeRoute(
  chain: WalletChain,
): { currency: string; network: string } | null {
  return STRIPE_ROUTE[chain] ?? null;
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

export function stripeCheckoutUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || parsed.hostname !== STRIPE_HOST) return null;
    if (parsed.searchParams.get("session_hash")) return null;
    const currency = parsed.searchParams.get("destination_currency");
    const network = parsed.searchParams.get("destination_network");
    const amount = parsed.searchParams.get("source_amount");
    if (!currency || !network || !amount || !(Number(amount) > 0)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalStripeCheckoutUrl(input: {
  currency: string;
  network: string;
  amount: string;
}): string {
  const url = new URL(STRIPE_BUY_URL);
  url.searchParams.set("destination_currency", input.currency);
  url.searchParams.set("destination_network", input.network);
  url.searchParams.set("source_amount", input.amount);
  return url.toString();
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

async function provisionedAddress(
  user: WalletUser,
  chain: WalletChain,
): Promise<string | null> {
  const { listUserAccounts } = await import("./portfolio");
  const accounts = await listUserAccounts(user.id);
  return accounts.find((row) => row.chain === chain)?.address ?? null;
}

export async function fiatCheckoutStatus(input: {
  user: WalletUser;
  chain: WalletChain;
}): Promise<OnrampStatus> {
  const address = await provisionedAddress(input.user, input.chain);
  if (!address) {
    return {
      ready: false,
      chain: input.chain,
      note: "Fiat checkout needs a provisioned wallet address.",
      error: "No provisioned address for this chain",
    };
  }
  if (!stripeRoute(input.chain) && !onrampProjectId()) {
    return {
      ready: false,
      chain: input.chain,
      note: "Fiat checkout stays closed until a WalletConnect project ID is configured.",
      error: "REOWN_PROJECT_ID is not configured",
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
    note: stripeRoute(input.chain)
      ? "Buy with fiat opens the normal Link buy checkout. Paste this wallet address when Link asks for it. The balance changes only after the chain shows the deposit."
      : "Buy with fiat opens a Meld checkout with this wallet address filled in. Stripe does not offer ATOM. The balance changes only after the chain shows the deposit.",
  };
}

async function createStripeCheckout(input: {
  chain: WalletChain;
  address: string;
  amount: string;
}): Promise<OnrampCheckout> {
  const route = stripeRoute(input.chain);
  const source = STRIPE_BUY_URL;
  if (!route) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source,
      note: "Stripe checkout is unavailable for this network.",
      error: `${CHAIN_CONFIGS[input.chain].displayName} is not on the Stripe onramp`,
    };
  }
  const amount = Number(input.amount).toFixed(2);
  const checkoutUrl = stripeCheckoutUrl(
    normalStripeCheckoutUrl({
      currency: route.currency,
      network: route.network,
      amount,
    }),
  );
  if (!checkoutUrl) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source,
      note: "Stripe returned no checkout URL.",
      error: "Checkout URL unavailable",
    };
  }
  const page = await fetchWithTimeout(checkoutUrl, {
    method: "GET",
    timeoutMs: 10000,
    revalidate: 0,
    cache: "no-store",
    headers: { accept: "text/html" },
  });
  if (!page.ok) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source,
      note: "The normal Link buy checkout did not open.",
      error: `Stripe checkout failed HTTP ${page.status}`,
    };
  }

  return {
    available: true,
    chain: input.chain,
    address: input.address,
    checkoutUrl,
    source,
    note: `Checkout opens the normal Link buy page for ${CHAIN_CONFIGS[input.chain].nativeAsset}. Paste ${input.address} when Link asks for the wallet address. The wallet balance changes only after the chain shows the deposit.`,
  };
}

async function createMeldCheckout(input: {
  user: WalletUser;
  chain: WalletChain;
  address: string;
  amount: number;
}): Promise<OnrampCheckout> {
  const asset = onrampAssetCode(input.chain);
  const source = WIDGET_URL;
  const id = onrampProjectId();
  if (!id) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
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
      walletAddress: input.address,
      externalCustomerId: input.user.id.slice(0, 49),
      sourceAmount: input.amount,
      sourceCurrencyCode: "USD",
      countryCode: "US",
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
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
      address: input.address,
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
  if (!page.ok || !widgetPageMatches(html, input.address, asset)) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source: url,
      note: "The fiat checkout did not open with this wallet address.",
      error: "Checkout page did not include the wallet address",
    };
  }

  return {
    available: true,
    chain: input.chain,
    address: input.address,
    checkoutUrl,
    source: url,
    note: `Checkout opens Meld for ${CHAIN_CONFIGS[input.chain].nativeAsset} with this wallet address filled in. Stripe does not offer ATOM. The wallet balance changes only after the chain shows the deposit.`,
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
  const address = await provisionedAddress(input.user, input.chain);
  if (!address) {
    return {
      available: false,
      chain: input.chain,
      address: null,
      checkoutUrl: null,
      source: stripeRoute(input.chain) ? STRIPE_BUY_URL : WIDGET_URL,
      note: "Fiat checkout needs a provisioned wallet address.",
      error: "No provisioned address for this chain",
    };
  }
  if (stripeRoute(input.chain)) {
    return createStripeCheckout({
      chain: input.chain,
      address,
      amount: input.fiatAmount,
    });
  }
  return createMeldCheckout({
    user: input.user,
    chain: input.chain,
    address,
    amount,
  });
}
