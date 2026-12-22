/**
 * Fiat buy checkout.
 * Bitcoin, Ethereum, and Solana open a Stripe Link onramp session for the
 * provisioned wallet address. Cosmos stays on the Meld widget because Stripe
 * does not offer ATOM. A checkout is not a fill.
 */
import { fetchWithTimeout } from "../http";
import type { WalletUser } from "./auth";
import { CHAIN_CONFIGS, type WalletChain } from "./config";

const WIDGET_URL = "https://rpc.walletconnect.org/v1/onramp/widget-url";
const STRIPE_CREATE_URL = "https://crypto.link.com/agents/create_session";
const STRIPE_RESUME_URL = "https://crypto.link.com/resume_session";
const STRIPE_SESSION_URL = "https://api.stripe.com/v1/crypto/internal/onramp_session";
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
    if (!parsed.searchParams.get("session_hash")) return null;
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

function jsonHasExactString(value: unknown, expected: string): boolean {
  if (typeof value === "string") return value === expected;
  if (Array.isArray(value)) return value.some((item) => jsonHasExactString(item, expected));
  if (value && typeof value === "object") {
    return Object.values(value).some((item) => jsonHasExactString(item, expected));
  }
  return false;
}

export function stripeSessionMatches(
  session: unknown,
  input: { address: string; currency: string; network: string; amount: string },
): boolean {
  return (
    jsonHasExactString(session, input.address) &&
    jsonHasExactString(session, input.currency) &&
    jsonHasExactString(session, input.network) &&
    jsonHasExactString(session, input.amount)
  );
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
      ? "Buy with fiat opens Stripe checkout. Sign in to Link there. The balance changes only after the chain shows the deposit."
      : "Buy with fiat opens a Meld checkout with this wallet address filled in. Stripe does not offer ATOM. The balance changes only after the chain shows the deposit.",
  };
}

async function createStripeCheckout(input: {
  chain: WalletChain;
  address: string;
  amount: string;
}): Promise<OnrampCheckout> {
  const route = stripeRoute(input.chain);
  const source = STRIPE_CREATE_URL;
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
  const body = new URLSearchParams({
    destination_currency: route.currency,
    destination_network: route.network,
    source_amount: amount,
    [`wallet_addresses[${route.network}]`]: input.address,
  });
  const created = await fetchWithTimeout(STRIPE_CREATE_URL, {
    method: "POST",
    timeoutMs: 10000,
    revalidate: 0,
    cache: "no-store",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body,
  });
  const createdText = await created.text();
  if (!created.ok) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source,
      note: "Stripe did not create a checkout.",
      error: createdText || `Stripe checkout failed HTTP ${created.status}`,
    };
  }
  let redirect = "";
  try {
    redirect = (JSON.parse(createdText) as { redirect_url?: string }).redirect_url || "";
  } catch {
    redirect = "";
  }
  const checkoutUrl = stripeCheckoutUrl(redirect);
  const sessionHash = checkoutUrl
    ? new URL(checkoutUrl).searchParams.get("session_hash")
    : null;
  if (!checkoutUrl || !sessionHash) {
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

  const resumed = await fetchWithTimeout(STRIPE_RESUME_URL, {
    method: "POST",
    timeoutMs: 10000,
    revalidate: 0,
    cache: "no-store",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams({ session_hash: sessionHash, referrer: "" }),
  });
  const resumedText = await resumed.text();
  let publishableKey = "";
  let clientSecret = "";
  try {
    const parsed = JSON.parse(resumedText) as {
      publishable_key?: string;
      onramp_session_client_secret?: string;
    };
    publishableKey = parsed.publishable_key || "";
    clientSecret = parsed.onramp_session_client_secret || "";
  } catch {
    publishableKey = "";
    clientSecret = "";
  }
  const sessionId = clientSecret.split("_secret_")[0] || "";
  if (!resumed.ok || !publishableKey.startsWith("pk_") || !sessionId.startsWith("cos_")) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source,
      note: "Stripe checkout could not be verified.",
      error: "Stripe session verification failed",
    };
  }

  const verifyUrl = `${STRIPE_SESSION_URL}?crypto_onramp_session=${encodeURIComponent(sessionId)}&client_secret=${encodeURIComponent(clientSecret)}`;
  const verified = await fetchWithTimeout(verifyUrl, {
    method: "GET",
    timeoutMs: 10000,
    revalidate: 0,
    cache: "no-store",
    headers: {
      accept: "application/json",
      authorization: `Basic ${Buffer.from(`${publishableKey}:`).toString("base64")}`,
    },
  });
  const verifiedText = await verified.text();
  let sessionJson: unknown = null;
  try {
    sessionJson = JSON.parse(verifiedText);
  } catch {
    sessionJson = null;
  }
  if (
    !verified.ok ||
    !stripeSessionMatches(sessionJson, {
      address: input.address,
      currency: route.currency,
      network: route.network,
      amount,
    })
  ) {
    return {
      available: false,
      chain: input.chain,
      address: input.address,
      checkoutUrl: null,
      source,
      note: "The Stripe checkout did not keep this wallet address.",
      error: "Checkout session did not include the wallet address",
    };
  }

  return {
    available: true,
    chain: input.chain,
    address: input.address,
    checkoutUrl,
    source,
    note: `Checkout opens Stripe for ${CHAIN_CONFIGS[input.chain].nativeAsset}. Sign in to Link to continue. The wallet balance changes only after the chain shows the deposit.`,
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
      source: stripeRoute(input.chain) ? STRIPE_CREATE_URL : WIDGET_URL,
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
