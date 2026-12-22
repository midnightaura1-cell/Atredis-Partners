import { sql } from "../db";
import { fetchMarketQuotes } from "../markets";
import { validateAddress } from "./address";
import { formatAtomic, parseDecimalToAtomic } from "./amounts";
import { validateIbcReceiver } from "./ibc";
import type { WalletUser } from "./auth";
import { writeAudit } from "./audit";
import { getWalletAdapter } from "./chains";
import {
  assertWalletNetwork,
  CHAIN_CONFIGS,
  MAINNET_TRANSFERS_ENABLED,
  type WalletChain,
} from "./config";
import { newId, newNonce } from "./crypto";
import { listUserAccounts } from "./portfolio";
import { assertRateLimit } from "./rate-limit";

export type TxIntent = {
  id: string;
  user_id: string;
  chain: WalletChain;
  network: string;
  asset: string;
  from_address: string;
  to_address: string;
  amount_atomic: string;
  amount_display: string;
  fee_atomic: string | null;
  fee_display: string | null;
  fee_asset: string | null;
  usd_estimate: string | null;
  unsigned_payload: string | null;
  status: string;
  approval_nonce: string;
  client_request_id: string;
  tx_hash: string | null;
  confirmations: number | null;
  error: string | null;
  created_at: string;
};

async function dailySentAtomic(
  userId: string,
  chain: WalletChain,
): Promise<bigint> {
  const rows = await sql<{ amount_atomic: string }>(
    `select amount_atomic from wallet_tx_intents
     where user_id = $1 and chain = $2
       and status in ('broadcast','confirmed','approved','signing')
       and created_at > NOW() - INTERVAL '1 day'`,
    [userId, chain],
  );
  return rows.reduce((sum, r) => sum + BigInt(r.amount_atomic), 0n);
}

export async function createIntent(input: {
  user: WalletUser;
  chain: WalletChain;
  toAddress: string;
  amount: string;
  clientRequestId: string;
  ip?: string | null;
  denom?: string;
  sourceChannel?: string;
}): Promise<TxIntent> {
  if (!MAINNET_TRANSFERS_ENABLED) {
    throw new Error("Mainnet transfers are disabled");
  }
  if (input.user.wallet_status !== "provisioned") {
    throw new Error("Wallet is not provisioned");
  }

  await assertRateLimit(`intent:${input.user.id}`, 20, 60 * 60 * 1000);

  const cfg = CHAIN_CONFIGS[input.chain];
  assertWalletNetwork(input.chain, cfg.network);
  const ibc = input.chain === "cosmos" && Boolean(input.sourceChannel);
  if (ibc) validateIbcReceiver(input.toAddress);
  else validateAddress(input.chain, input.toAddress);

  const accounts = await listUserAccounts(input.user.id);
  const account = accounts.find((a) => a.chain === input.chain);
  if (!account) throw new Error("No provisioned address for chain");
  validateAddress(input.chain, account.address);
  if (account.address === input.toAddress.trim()) {
    throw new Error("Recipient cannot be the sender address");
  }

  const denom = input.chain === "cosmos" ? input.denom?.trim() || "uatom" : cfg.nativeAsset;
  const knownDecimals =
    input.chain !== "cosmos" || denom === "uatom" ? cfg.decimals : null;
  const amountAtomic =
    knownDecimals == null
      ? (() => {
          if (!/^\d+$/.test(input.amount.trim())) {
            throw new Error(
              "IBC token amounts must be integer atomic units until decimals are known",
            );
          }
          const atomic = BigInt(input.amount.trim());
          if (atomic <= 0n) throw new Error("Amount must be greater than zero");
          return atomic;
        })()
      : parseDecimalToAtomic(input.amount, knownDecimals);
  if (
    (input.chain !== "cosmos" || denom === "uatom") &&
    amountAtomic > cfg.maxSendAtomic
  ) {
    throw new Error("Amount exceeds per-transaction withdrawal limit");
  }
  if (input.chain !== "cosmos" || denom === "uatom") {
    const sentToday = await dailySentAtomic(input.user.id, input.chain);
    if (sentToday + amountAtomic > cfg.dailySendLimitAtomic) {
      throw new Error("Amount exceeds daily withdrawal limit");
    }
  }

  const adapter = getWalletAdapter(input.chain);
  const unsigned = await adapter.buildUnsignedTransfer({
    from: account.address,
    to: input.toAddress.trim(),
    amountAtomic,
    denom: input.chain === "cosmos" ? denom : undefined,
    sourceChannel: ibc ? input.sourceChannel : undefined,
  });

  if (input.chain !== "cosmos") {
    const balance = await adapter.getBalance(account.address);
    if (!balance.available || balance.atomic == null) {
      throw new Error(balance.error || "Unable to read live balance");
    }
    if (BigInt(balance.atomic) < amountAtomic + BigInt(unsigned.feeAtomic)) {
      throw new Error("Insufficient balance for amount + network fee");
    }
  }

  const markets = await fetchMarketQuotes();
  const price =
    markets.quotes.find((q) => q.symbol === cfg.nativeAsset)?.priceUsd ?? null;
  const usd =
    price != null ? Number(formatAtomic(amountAtomic, cfg.decimals)) * price : null;

  const id = newId("txn");
  const nonce = newNonce();
  await sql(
    `insert into wallet_tx_intents (
      id, user_id, chain, network, asset, from_address, to_address,
      amount_atomic, amount_display, fee_atomic, fee_display, fee_asset,
      usd_estimate, unsigned_payload, status, approval_nonce, client_request_id
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pending_approval',$15,$16
    )`,
    [
      id,
      input.user.id,
      input.chain,
      cfg.network,
      input.chain === "cosmos" && denom !== "uatom" ? denom : cfg.nativeAsset,
      account.address,
      input.toAddress.trim(),
      amountAtomic.toString(),
      knownDecimals == null
        ? amountAtomic.toString()
        : formatAtomic(amountAtomic, knownDecimals),
      unsigned.feeAtomic,
      unsigned.feeDisplay,
      unsigned.feeAsset,
      usd,
      unsigned.unsignedPayload,
      nonce,
      input.clientRequestId,
    ],
  );

  await writeAudit({
    userId: input.user.id,
    action: "tx_intent_created",
    detail: { intentId: id, chain: input.chain, network: cfg.network },
    ip: input.ip,
  });

  const intent = await getIntentForUser(input.user.id, id);
  if (!intent) throw new Error("Failed to create intent");
  return intent;
}

export async function getIntentForUser(
  userId: string,
  intentId: string,
): Promise<TxIntent | null> {
  const rows = await sql<TxIntent>(
    `select id, user_id, chain, network, asset, from_address, to_address,
            amount_atomic, amount_display, fee_atomic, fee_display, fee_asset,
            usd_estimate::text, unsigned_payload, status, approval_nonce,
            client_request_id, tx_hash, confirmations, error, created_at::text
     from wallet_tx_intents where id = $1 and user_id = $2`,
    [intentId, userId],
  );
  return rows[0] ?? null;
}

export async function listIntents(userId: string): Promise<TxIntent[]> {
  return sql<TxIntent>(
    `select id, user_id, chain, network, asset, from_address, to_address,
            amount_atomic, amount_display, fee_atomic, fee_display, fee_asset,
            usd_estimate::text, unsigned_payload, status, approval_nonce,
            client_request_id, tx_hash, confirmations, error, created_at::text
     from wallet_tx_intents where user_id = $1
     order by created_at desc limit 100`,
    [userId],
  );
}

export async function approveIntent(input: {
  user: WalletUser;
  intentId: string;
  approvalNonce: string;
  ip?: string | null;
}): Promise<TxIntent> {
  await assertRateLimit(`approve:${input.user.id}`, 30, 60 * 60 * 1000);
  const intent = await getIntentForUser(input.user.id, input.intentId);
  if (!intent) throw new Error("Intent not found");
  if (intent.status !== "pending_approval") {
    throw new Error("Intent is not awaiting approval");
  }
  if (intent.approval_nonce !== input.approvalNonce) {
    throw new Error("Approval nonce mismatch (possible replay)");
  }
  assertWalletNetwork(intent.chain, intent.network);
  if (!intent.unsigned_payload) {
    throw new Error("Intent missing unsigned payload");
  }

  // Rotate nonce immediately to block replay of the same approval.
  const nextNonce = newNonce();
  await sql(
    `update wallet_tx_intents
     set status = 'signing', approval_nonce = $3, approved_at = NOW(), updated_at = NOW()
     where id = $1 and user_id = $2 and status = 'pending_approval'`,
    [intent.id, input.user.id, nextNonce],
  );

  try {
    const adapter = getWalletAdapter(intent.chain);
    const result = await adapter.signAndBroadcast({
      from: intent.from_address,
      unsigned: {
        unsignedPayload: intent.unsigned_payload,
        feeAtomic: intent.fee_atomic || "0",
        feeDisplay: intent.fee_display || "0",
        feeAsset: intent.fee_asset || intent.asset,
        metadata: {},
      },
    });
    await sql(
      `update wallet_tx_intents
       set status = 'broadcast', tx_hash = $3, broadcast_at = NOW(), updated_at = NOW(), error = null
       where id = $1 and user_id = $2`,
      [intent.id, input.user.id, result.txHash],
    );
    await writeAudit({
      userId: input.user.id,
      action: "tx_broadcast",
      detail: { intentId: intent.id, txHash: result.txHash },
      ip: input.ip,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Sign/broadcast failed";
    await sql(
      `update wallet_tx_intents
       set status = 'failed', error = $3, updated_at = NOW()
       where id = $1 and user_id = $2`,
      [intent.id, input.user.id, message],
    );
    await writeAudit({
      userId: input.user.id,
      action: "tx_failed",
      detail: { intentId: intent.id, error: message },
      ip: input.ip,
    });
    throw new Error(message);
  }

  const updated = await getIntentForUser(input.user.id, intent.id);
  if (!updated) throw new Error("Intent missing after broadcast");
  return updated;
}

export async function refreshIntentStatus(
  userId: string,
  intentId: string,
): Promise<TxIntent | null> {
  const intent = await getIntentForUser(userId, intentId);
  if (!intent?.tx_hash) return intent;
  const status = await getWalletAdapter(intent.chain).getConfirmation(
    intent.tx_hash,
  );
  if (!status.found) return intent;
  const nextStatus = status.failed
    ? "failed"
    : status.confirmed
      ? "confirmed"
      : "broadcast";
  await sql(
    `update wallet_tx_intents
     set status = $3, confirmations = $4, updated_at = NOW()
     where id = $1 and user_id = $2`,
    [intentId, userId, nextStatus, status.confirmations],
  );
  return getIntentForUser(userId, intentId);
}
