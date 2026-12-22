/**
 * Buy, sell, and swap quotes from live public venues.
 * Fiat quotes are conversions only. Fiat buy checkout is a separate onramp URL and is not a fill. Swap broadcast requires the Nexus signer and explicit approval.
 */
import {
  createPublicClient,
  http,
  type Hex,
  serializeTransaction,
} from "viem";
import { mainnet } from "viem/chains";
import { fetchWithTimeout } from "../http";
import { sql } from "../db";
import { formatAtomic, parseDecimalToAtomic } from "./amounts";
import type { WalletUser } from "./auth";
import { writeAudit } from "./audit";
import { getWalletAdapter } from "./chains";
import {
  assertWalletNetwork,
  CHAIN_CONFIGS,
  type WalletChain,
} from "./config";
import { newId, newNonce } from "./crypto";
import { fetchMarketQuotes } from "../markets";
import { listUserAccounts } from "./portfolio";
import { assertRateLimit } from "./rate-limit";
import { mpcProvider } from "./signer";

const JUPITER_QUOTE = "https://lite-api.jup.ag/swap/v1/quote";
const JUPITER_SWAP = "https://lite-api.jup.ag/swap/v1/swap";
const SOL_MINT = "So11111111111111111111111111111111111111112";
const SOL_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const ETH_NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const ETH_USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const OSMOSIS_QUOTE = "https://sqs.osmosis.zone/router/quote";
const OSMOSIS_ATOM =
  "ibc/27394FB092D2ECCD56123C74F36E4C1F926001CEADA9CA97EA622B25F41E5EB2";

export type FiatSide = "buy" | "sell";

export type TradeQuote = {
  available: boolean;
  kind: "fiat" | "swap";
  chain: WalletChain;
  venue: string;
  inputAsset: string;
  outputAsset: string;
  amountIn: string;
  amountOut: string | null;
  minOut: string | null;
  priceUsd: number | null;
  source: string;
  executable: boolean;
  note: string;
  error?: string;
  raw?: unknown;
};

export type SwapIntent = {
  id: string;
  chain: WalletChain;
  network: string;
  input_asset: string;
  output_asset: string;
  amount_display: string;
  expected_out_display: string;
  venue: string;
  status: string;
  approval_nonce: string;
  tx_hash: string | null;
  error: string | null;
};

function symbolForChain(chain: WalletChain): string {
  return CHAIN_CONFIGS[chain].nativeAsset;
}

export async function quoteFiat(input: {
  side: FiatSide;
  chain: WalletChain;
  amount: string;
}): Promise<TradeQuote> {
  const cfg = CHAIN_CONFIGS[input.chain];
  const markets = await fetchMarketQuotes();
  const quote = markets.quotes.find((row) => row.symbol === cfg.nativeAsset);
  const price = quote?.priceUsd ?? null;
  const source = quote?.source || markets.source;
  if (price == null || !Number.isFinite(price) || price <= 0) {
    return {
      available: false,
      kind: "fiat",
      chain: input.chain,
      venue: "coingecko",
      inputAsset: input.side === "buy" ? "USD" : cfg.nativeAsset,
      outputAsset: input.side === "buy" ? cfg.nativeAsset : "USD",
      amountIn: input.amount,
      amountOut: null,
      minOut: null,
      priceUsd: null,
      source,
      executable: false,
      note: "Fiat buy and sell stay closed until a venue is connected. No fill is invented.",
      error: quote?.error || markets.error || "Live market price unavailable",
    };
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount must be a positive number");
  }
  const amountOut =
    input.side === "buy"
      ? (amount / price).toFixed(cfg.decimals)
      : (amount * price).toFixed(2);
  return {
    available: true,
    kind: "fiat",
    chain: input.chain,
    venue: "coingecko",
    inputAsset: input.side === "buy" ? "USD" : cfg.nativeAsset,
    outputAsset: input.side === "buy" ? cfg.nativeAsset : "USD",
    amountIn: input.amount,
    amountOut,
    minOut: null,
    priceUsd: price,
    source,
    executable: false,
    note:
      input.side === "buy"
        ? "Live market conversion only. Buy with fiat opens the normal Link buy checkout for Bitcoin, Ethereum, and Solana. Paste the wallet address when Link asks for it. Cosmos uses Meld because Stripe does not offer ATOM. The balance changes after the chain shows the deposit."
        : "Live market conversion only. Fiat sell is not connected to an execution venue.",
  };
}

async function quoteJupiter(amountAtomic: string, sellSol: boolean): Promise<TradeQuote> {
  const inputMint = sellSol ? SOL_MINT : SOL_USDC;
  const outputMint = sellSol ? SOL_USDC : SOL_MINT;
  const source = `${JUPITER_QUOTE}?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountAtomic}&slippageBps=50`;
  const res = await fetchWithTimeout(source, {
    timeoutMs: 8000,
    revalidate: 0,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Jupiter quote HTTP ${res.status}`);
  const raw = (await res.json()) as {
    inAmount?: string;
    outAmount?: string;
    otherAmountThreshold?: string;
  };
  if (!raw.outAmount) throw new Error("Jupiter returned no output amount");
  return {
    available: true,
    kind: "swap",
    chain: "solana",
    venue: "jupiter",
    inputAsset: sellSol ? "SOL" : "USDC",
    outputAsset: sellSol ? "USDC" : "SOL",
    amountIn: sellSol
      ? formatAtomic(BigInt(raw.inAmount || amountAtomic), 9)
      : formatAtomic(BigInt(raw.inAmount || amountAtomic), 6),
    amountOut: sellSol
      ? formatAtomic(BigInt(raw.outAmount), 6)
      : formatAtomic(BigInt(raw.outAmount), 9),
    minOut: raw.otherAmountThreshold
      ? sellSol
        ? formatAtomic(BigInt(raw.otherAmountThreshold), 6)
        : formatAtomic(BigInt(raw.otherAmountThreshold), 9)
      : null,
    priceUsd: null,
    source,
    executable: true,
    note: "Live Jupiter quote. Execution signs only after explicit approval.",
    raw,
  };
}

async function quoteParaswap(amountAtomic: string, sellEth: boolean): Promise<TradeQuote> {
  const srcToken = sellEth ? ETH_NATIVE : ETH_USDC;
  const destToken = sellEth ? ETH_USDC : ETH_NATIVE;
  const srcDecimals = sellEth ? 18 : 6;
  const destDecimals = sellEth ? 6 : 18;
  const source = `https://api.paraswap.io/prices?srcToken=${srcToken}&destToken=${destToken}&amount=${amountAtomic}&srcDecimals=${srcDecimals}&destDecimals=${destDecimals}&side=SELL&network=1`;
  const res = await fetchWithTimeout(source, {
    timeoutMs: 8000,
    revalidate: 0,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`ParaSwap quote HTTP ${res.status}`);
  const raw = (await res.json()) as {
    priceRoute?: { srcAmount?: string; destAmount?: string };
  };
  const destAmount = raw.priceRoute?.destAmount;
  if (!destAmount) throw new Error("ParaSwap returned no output amount");
  return {
    available: true,
    kind: "swap",
    chain: "ethereum",
    venue: "paraswap",
    inputAsset: sellEth ? "ETH" : "USDC",
    outputAsset: sellEth ? "USDC" : "ETH",
    amountIn: formatAtomic(BigInt(raw.priceRoute?.srcAmount || amountAtomic), srcDecimals),
    amountOut: formatAtomic(BigInt(destAmount), destDecimals),
    minOut: null,
    priceUsd: null,
    source,
    executable: true,
    note: "Live ParaSwap quote. Execution signs only after explicit approval.",
    raw,
  };
}

async function quoteOsmosis(amountAtomic: string): Promise<TradeQuote> {
  const source = `${OSMOSIS_QUOTE}?tokenIn=${amountAtomic}${OSMOSIS_ATOM}&tokenOutDenom=uosmo`;
  const res = await fetchWithTimeout(source, {
    timeoutMs: 8000,
    revalidate: 0,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Osmosis quote HTTP ${res.status}`);
  const raw = (await res.json()) as {
    amount_in?: { amount?: string };
    amount_out?: string;
  };
  if (!raw.amount_out) throw new Error("Osmosis returned no output amount");
  return {
    available: true,
    kind: "swap",
    chain: "cosmos",
    venue: "osmosis",
    inputAsset: "ATOM on Osmosis",
    outputAsset: "OSMO",
    amountIn: formatAtomic(BigInt(raw.amount_in?.amount || amountAtomic), 6),
    amountOut: formatAtomic(BigInt(raw.amount_out), 6),
    minOut: null,
    priceUsd: null,
    source,
    executable: false,
    note: "Live Osmosis quote for ATOM already on Osmosis. Nexus does not bridge Hub funds or sign Osmosis swaps from the Hub account.",
    raw,
  };
}

export async function quoteSwap(input: {
  chain: WalletChain;
  amount: string;
  direction: "sell-native" | "buy-native";
}): Promise<TradeQuote> {
  const cfg = CHAIN_CONFIGS[input.chain];
  try {
    if (input.chain === "bitcoin") {
      return {
        available: false,
        kind: "swap",
        chain: "bitcoin",
        venue: "none",
        inputAsset: "BTC",
        outputAsset: "BTC",
        amountIn: input.amount,
        amountOut: null,
        minOut: null,
        priceUsd: null,
        source: cfg.rpcUrl,
        executable: false,
        note: "Bitcoin has no in-wallet swap venue. Use send, receive, or a live USD quote.",
        error: "No Bitcoin swap venue is connected",
      };
    }
    if (input.chain === "solana") {
      const sellSol = input.direction === "sell-native";
      const atomic = parseDecimalToAtomic(input.amount, sellSol ? 9 : 6);
      return await quoteJupiter(atomic.toString(), sellSol);
    }
    if (input.chain === "ethereum") {
      const sellEth = input.direction === "sell-native";
      const atomic = parseDecimalToAtomic(input.amount, sellEth ? 18 : 6);
      return await quoteParaswap(atomic.toString(), sellEth);
    }
    const atomic = parseDecimalToAtomic(input.amount, 6);
    return await quoteOsmosis(atomic.toString());
  } catch (error) {
    return {
      available: false,
      kind: "swap",
      chain: input.chain,
      venue: input.chain === "solana" ? "jupiter" : input.chain === "ethereum" ? "paraswap" : "osmosis",
      inputAsset: symbolForChain(input.chain),
      outputAsset: input.chain === "cosmos" ? "OSMO" : "USDC",
      amountIn: input.amount,
      amountOut: null,
      minOut: null,
      priceUsd: null,
      source: cfg.rpcUrl,
      executable: false,
      note: "Swap quote unavailable. No output amount is invented.",
      error: error instanceof Error ? error.message : "Quote failed",
    };
  }
}

async function assertSwapBalance(
  chain: WalletChain,
  from: string,
  amount: string,
  direction: "sell-native" | "buy-native",
): Promise<void> {
  if (chain === "solana" && direction === "sell-native") {
    const balance = await getWalletAdapter("solana").getBalance(from);
    if (!balance.available || balance.atomic == null) {
      throw new Error(balance.error || "Unable to read live SOL balance");
    }
    const needed = parseDecimalToAtomic(amount, 9);
    if (BigInt(balance.atomic) < needed) {
      throw new Error("Insufficient SOL balance for this swap");
    }
    return;
  }
  if (chain === "ethereum" && direction === "sell-native") {
    const balance = await getWalletAdapter("ethereum").getBalance(from);
    if (!balance.available || balance.atomic == null) {
      throw new Error(balance.error || "Unable to read live ETH balance");
    }
    const needed = parseDecimalToAtomic(amount, 18);
    if (BigInt(balance.atomic) < needed) {
      throw new Error("Insufficient ETH balance for this swap");
    }
    return;
  }
  throw new Error(
    "This swap direction needs a live token balance read that is not available yet",
  );
}

async function userChainAddress(user: WalletUser, chain: WalletChain): Promise<string> {
  if (user.wallet_status !== "provisioned") {
    throw new Error("Wallet is not provisioned");
  }
  const accounts = await listUserAccounts(user.id);
  const account = accounts.find((row) => row.chain === chain);
  if (!account) throw new Error("No provisioned address for chain");
  return account.address;
}

export async function prepareSwap(input: {
  user: WalletUser;
  chain: WalletChain;
  amount: string;
  direction: "sell-native" | "buy-native";
  clientRequestId: string;
  ip?: string | null;
}): Promise<SwapIntent> {
  if (input.chain !== "solana" && input.chain !== "ethereum") {
    throw new Error("Executable swaps are available for Solana and Ethereum only");
  }
  await assertRateLimit(`swap:${input.user.id}`, 20, 60 * 60 * 1000);
  const cfg = CHAIN_CONFIGS[input.chain];
  assertWalletNetwork(input.chain, cfg.network);
  const from = await userChainAddress(input.user, input.chain);
  await assertSwapBalance(input.chain, from, input.amount, input.direction);
  const quote = await quoteSwap({
    chain: input.chain,
    amount: input.amount,
    direction: input.direction,
  });
  if (!quote.available || !quote.executable || !quote.raw) {
    throw new Error(quote.error || "Live swap quote unavailable");
  }

  let unsignedPayload = "";
  let feeAtomic: string | null = null;
  let feeDisplay: string | null = null;
  if (input.chain === "solana") {
    const res = await fetchWithTimeout(JUPITER_SWAP, {
      method: "POST",
      timeoutMs: 10000,
      revalidate: 0,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        quoteResponse: quote.raw,
        userPublicKey: from,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
    });
    const data = (await res.json()) as { swapTransaction?: string; error?: string };
    if (!res.ok || !data.swapTransaction) {
      throw new Error(data.error || "Jupiter did not return a swap transaction");
    }
    unsignedPayload = Buffer.from(data.swapTransaction, "base64").toString("hex");
    const fee = await getWalletAdapter("solana").estimateFee({
      from,
      to: from,
      amountAtomic: 1n,
    });
    feeAtomic = fee.feeAtomic;
    feeDisplay = fee.feeDisplay;
  } else {
    const priceRoute = (quote.raw as { priceRoute?: unknown }).priceRoute;
    if (!priceRoute) throw new Error("ParaSwap price route missing");
    const res = await fetchWithTimeout("https://api.paraswap.io/transactions/1", {
      method: "POST",
      timeoutMs: 10000,
      revalidate: 0,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        priceRoute,
        srcToken: input.direction === "sell-native" ? ETH_NATIVE : ETH_USDC,
        destToken: input.direction === "sell-native" ? ETH_USDC : ETH_NATIVE,
        srcAmount: (priceRoute as { srcAmount?: string }).srcAmount,
        destAmount: (priceRoute as { destAmount?: string }).destAmount,
        userAddress: from,
        partner: "nexus",
        srcDecimals: input.direction === "sell-native" ? 18 : 6,
        destDecimals: input.direction === "sell-native" ? 6 : 18,
      }),
    });
    const tx = (await res.json()) as {
      to?: string;
      data?: string;
      value?: string;
      gas?: string;
      error?: string;
    };
    if (!res.ok || !tx.to || !tx.data) {
      throw new Error(tx.error || "ParaSwap did not return a transaction");
    }
    const client = createPublicClient({
      chain: mainnet,
      transport: http(cfg.rpcUrl),
    });
    const [nonce, fees] = await Promise.all([
      client.getTransactionCount({ address: from as Hex }),
      client.estimateFeesPerGas(),
    ]);
    const gas = BigInt(tx.gas || "350000");
    const unsigned = serializeTransaction({
      chainId: 1,
      type: "eip1559",
      nonce,
      to: tx.to as Hex,
      data: tx.data as Hex,
      value: BigInt(tx.value || "0"),
      gas,
      maxFeePerGas: fees.maxFeePerGas ?? 20_000_000_000n,
      maxPriorityFeePerGas: fees.maxPriorityFeePerGas ?? 1_000_000_000n,
    });
    unsignedPayload = unsigned.slice(2);
    const fee = gas * (fees.maxFeePerGas ?? 20_000_000_000n);
    feeAtomic = fee.toString();
    feeDisplay = formatAtomic(fee, 18);
  }

  const id = newId("swp");
  const nonce = newNonce();
  await sql(
    `insert into wallet_swap_intents (
      id, user_id, chain, network, input_asset, output_asset,
      amount_atomic, amount_display, expected_out_atomic, expected_out_display,
      min_out_atomic, venue, quote_source, unsigned_payload, fee_atomic, fee_display,
      fee_asset, status, approval_nonce, client_request_id
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'pending_approval',$18,$19
    )`,
    [
      id,
      input.user.id,
      input.chain,
      cfg.network,
      quote.inputAsset,
      quote.outputAsset,
      input.amount,
      quote.amountIn,
      quote.amountOut,
      quote.amountOut,
      quote.minOut,
      quote.venue,
      quote.source,
      unsignedPayload,
      feeAtomic,
      feeDisplay,
      cfg.nativeAsset,
      nonce,
      input.clientRequestId,
    ],
  );
  await writeAudit({
    userId: input.user.id,
    action: "swap_intent_created",
    detail: { intentId: id, chain: input.chain, venue: quote.venue },
    ip: input.ip,
  });
  const created = await getSwapIntent(input.user.id, id);
  if (!created) throw new Error("Failed to create swap intent");
  return created;
}

export async function getSwapIntent(
  userId: string,
  intentId: string,
): Promise<SwapIntent | null> {
  const rows = await sql<SwapIntent>(
    `select id, chain, network, input_asset, output_asset, amount_display,
            expected_out_display, venue, status, approval_nonce, tx_hash, error
     from wallet_swap_intents where id = $1 and user_id = $2`,
    [intentId, userId],
  );
  return rows[0] ?? null;
}

export async function approveSwap(input: {
  user: WalletUser;
  intentId: string;
  approvalNonce: string;
  ip?: string | null;
}): Promise<SwapIntent> {
  await assertRateLimit(`swap-approve:${input.user.id}`, 20, 60 * 60 * 1000);
  const rows = await sql<{
    id: string;
    chain: WalletChain;
    network: string;
    status: string;
    approval_nonce: string;
    unsigned_payload: string;
    input_asset: string;
  }>(
    `select id, chain, network, status, approval_nonce, unsigned_payload, input_asset
     from wallet_swap_intents where id = $1 and user_id = $2`,
    [input.intentId, input.user.id],
  );
  const intent = rows[0];
  if (!intent) throw new Error("Swap intent not found");
  if (intent.status !== "pending_approval") {
    throw new Error("Swap intent is not awaiting approval");
  }
  if (intent.approval_nonce !== input.approvalNonce) {
    throw new Error("Approval nonce mismatch (possible replay)");
  }
  assertWalletNetwork(intent.chain, intent.network);
  const from = await userChainAddress(input.user, intent.chain);
  const nextNonce = newNonce();
  await sql(
    `update wallet_swap_intents
     set status = 'signing', approval_nonce = $3, updated_at = NOW()
     where id = $1 and user_id = $2 and status = 'pending_approval'`,
    [intent.id, input.user.id, nextNonce],
  );
  try {
    const type =
      intent.chain === "solana"
        ? "TRANSACTION_TYPE_SOLANA"
        : "TRANSACTION_TYPE_ETHEREUM";
    const signed = await mpcProvider.signTransaction({
      signWith: from,
      unsignedTransaction: intent.unsigned_payload,
      type,
    });
    const broadcast = await getWalletAdapter(intent.chain).broadcastSigned(signed);
    await sql(
      `update wallet_swap_intents
       set status = 'broadcast', tx_hash = $3, error = null, updated_at = NOW()
       where id = $1 and user_id = $2`,
      [intent.id, input.user.id, broadcast.txHash],
    );
    await writeAudit({
      userId: input.user.id,
      action: "swap_broadcast",
      detail: { intentId: intent.id, txHash: broadcast.txHash },
      ip: input.ip,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Swap failed";
    await sql(
      `update wallet_swap_intents
       set status = 'failed', error = $3, updated_at = NOW()
       where id = $1 and user_id = $2`,
      [intent.id, input.user.id, message],
    );
    throw new Error(message);
  }
  const updated = await getSwapIntent(input.user.id, intent.id);
  if (!updated) throw new Error("Swap intent missing after broadcast");
  return updated;
}
