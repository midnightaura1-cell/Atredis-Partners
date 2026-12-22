/**
 * Fiat buy checkout via the WalletConnect onramp URL generator.
 * A checkout URL is returned only when the live API accepts the request.
 * Quotes are never mocked, and a checkout is not treated as a fill.
 */
import { fetchWithTimeout } from "../http";
import type { WalletUser } from "./auth";
import { CHAIN_CONFIGS, type WalletChain } from "./config";

const ONRAMP_URL = "https://rpc.walletconnect.org/v1/generators/onrampurl";
/** Reown's published localhost project ID. Docs say it works only on localhost. */
const LOCALHOST_PROJECT_ID = "b56e18d47c72ab683b10814fe9495694";

const CHAIN_CAIP: Partial<Record<WalletChain, string>> = {
  bitcoin: "bip122:000000000019d6689c085ae165831e93",
  ethereum: "eip155:1",
  solana: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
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

export function onrampChainId(chain: WalletChain): string | null {
  return CHAIN_CAIP[chain] ?? null;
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
  const caip = onrampChainId(input.chain);
  if (!caip) {
    return {
      ready: false,
      chain: input.chain,
      note: "Fiat checkout is unavailable for this network.",
      error: `${CHAIN_CONFIGS[input.chain].displayName} is not on the WalletConnect onramp chain list`,
    };
  }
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
    fiatAmount: "1",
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
    note: "Buy with fiat asks the WalletConnect onramp for a checkout URL. The balance changes only after the chain shows the deposit.",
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
  const caip = onrampChainId(input.chain);
  const source = ONRAMP_URL;
  if (!caip) {
    return {
      available: false,
      chain: input.chain,
      address: null,
      checkoutUrl: null,
      source,
      note: "Fiat checkout is unavailable for this network.",
      error: `${CHAIN_CONFIGS[input.chain].displayName} is not on the WalletConnect onramp chain list`,
    };
  }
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

  const partnerUserId = input.user.id.slice(0, 49);
  const url = `${ONRAMP_URL}?projectId=${encodeURIComponent(id)}`;
  const res = await fetchWithTimeout(url, {
    method: "POST",
    timeoutMs: 8000,
    revalidate: 0,
    cache: "no-store",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      destinationWallets: [
        {
          address: account.address,
          blockchains: [caip],
        },
      ],
      partnerUserId,
      defaultNetwork: caip,
      defaultExperience: "buy",
      presetFiatAmount: amount,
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
  if (!parsed.url || !/^https:\/\//.test(parsed.url)) {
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
  let checkout: URL;
  try {
    checkout = new URL(parsed.url);
  } catch {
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
  if (
    checkout.hostname === "pay.coinbase.com" &&
    !checkout.searchParams.get("sessionToken")
  ) {
    return {
      available: false,
      chain: input.chain,
      address: account.address,
      checkoutUrl: null,
      source: url,
      note: "The fiat provider rejected this checkout URL.",
      error:
        "Coinbase Onramp requires a sessionToken. The WalletConnect checkout URL did not include one.",
    };
  }
  return {
    available: true,
    chain: input.chain,
    address: account.address,
    checkoutUrl: parsed.url,
    source: url,
    note: "Checkout opens the fiat provider. The wallet balance changes only after the chain shows the deposit.",
  };
}
