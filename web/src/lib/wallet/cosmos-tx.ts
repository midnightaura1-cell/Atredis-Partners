/**
 * Cosmos Hub bank and IBC transaction construction.
 * Signing uses the Nexus server signer. Private keys never reach the frontend.
 */
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  encodePubkey,
  makeAuthInfoBytes,
  makeSignBytes,
  makeSignDoc,
  Registry,
} from "@cosmjs/proto-signing";
import { toBase64, fromBase64, fromHex, toHex } from "@cosmjs/encoding";
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx";
import { MsgTransfer } from "cosmjs-types/ibc/applications/transfer/v1/tx";
import { bech32 } from "bech32";
import { fetchWithTimeout } from "../http";
import { sql } from "../db";
import { formatAtomic } from "./amounts";
import { CHAIN_CONFIGS } from "./config";
import { fetchDenomBalance, fetchTransferChannel, validateIbcReceiver } from "./ibc";
import { mpcProvider } from "./signer";
import { validateAddress } from "./address";

const CFG = CHAIN_CONFIGS.cosmos;
const CHAIN_ID = "cosmoshub-4";
const GAS_ADJUSTMENT_NUM = 14n;
const GAS_ADJUSTMENT_DEN = 10n;
const FALLBACK_GAS = 250_000n;
const SECP256K1_N = BigInt(
  "0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141",
);

export type CosmosTxKind = "bank" | "ibc";

export type CosmosUnsignedPayload = {
  kind: CosmosTxKind;
  chainId: string;
  from: string;
  to: string;
  denom: string;
  amountAtomic: string;
  sourceChannel?: string;
};

const registry = new Registry([
  ["/cosmos.bank.v1beta1.MsgSend", MsgSend],
  ["/ibc.applications.transfer.v1.MsgTransfer", MsgTransfer],
]);

async function getJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const res = await fetchWithTimeout(url, {
    timeoutMs,
    revalidate: 0,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return (await res.json()) as T;
}

export function parseCosmosPayload(raw: string): CosmosUnsignedPayload {
  const parsed = JSON.parse(raw) as CosmosUnsignedPayload;
  if (parsed.kind !== "bank" && parsed.kind !== "ibc") {
    throw new Error("Cosmos payload kind is invalid");
  }
  if (parsed.chainId !== CHAIN_ID) {
    throw new Error("Cosmos payload is not cosmoshub-4");
  }
  if (!parsed.from || !parsed.to || !parsed.denom || !parsed.amountAtomic) {
    throw new Error("Cosmos payload is incomplete");
  }
  return parsed;
}

function unwrapAccount(account: Record<string, unknown> | undefined): {
  accountNumber: bigint;
  sequence: bigint;
} {
  if (!account) throw new Error("Cosmos account was not returned");
  const base =
    (account.base_account as Record<string, unknown> | undefined) ??
    ((account.base_vesting_account as Record<string, unknown> | undefined)
      ?.base_account as Record<string, unknown> | undefined) ??
    account;
  if (base.account_number == null || base.sequence == null) {
    throw new Error("Cosmos account number or sequence unavailable");
  }
  return {
    accountNumber: BigInt(String(base.account_number)),
    sequence: BigInt(String(base.sequence)),
  };
}

async function loadAccount(address: string) {
  const data = await getJson<{ account?: Record<string, unknown> }>(
    `${CFG.rpcUrl}/cosmos/auth/v1beta1/accounts/${address}`,
  );
  return unwrapAccount(data.account);
}

function parseMinGasPrice(value: string): { numerator: bigint; scale: bigint } {
  const match = /^(\d+)(?:\.(\d+))?uatom$/.exec(value.trim());
  if (!match) throw new Error("Node minimum gas price is not in uatom");
  const whole = match[1];
  const frac = match[2] ?? "";
  const scale = 10n ** BigInt(frac.length);
  const numerator = BigInt(whole + frac);
  if (numerator <= 0n) throw new Error("Node minimum gas price is zero");
  return { numerator, scale };
}

async function liveGasPrice() {
  const source = `${CFG.rpcUrl}/cosmos/base/node/v1beta1/config`;
  const data = await getJson<{ minimum_gas_price?: string }>(source);
  if (!data.minimum_gas_price) {
    throw new Error("Node did not return a minimum gas price");
  }
  return { ...parseMinGasPrice(data.minimum_gas_price), source, raw: data.minimum_gas_price };
}

function feeFromGas(
  gas: bigint,
  price: { numerator: bigint; scale: bigint },
): bigint {
  const fee = (gas * price.numerator + price.scale - 1n) / price.scale;
  if (fee <= 0n) throw new Error("Computed Cosmos fee is zero");
  return fee;
}

function encodeMessages(payload: CosmosUnsignedPayload): Uint8Array {
  if (payload.kind === "bank") {
    validateAddress("cosmos", payload.from);
    validateAddress("cosmos", payload.to);
    const msg = {
      typeUrl: "/cosmos.bank.v1beta1.MsgSend",
      value: MsgSend.fromPartial({
        fromAddress: payload.from,
        toAddress: payload.to,
        amount: [{ denom: payload.denom, amount: payload.amountAtomic }],
      }),
    };
    return registry.encodeTxBody({ messages: [msg], memo: "nexus-wallet" });
  }
  validateAddress("cosmos", payload.from);
  validateIbcReceiver(payload.to);
  if (!payload.sourceChannel) throw new Error("IBC source channel required");
  const timeout = BigInt(Date.now() + 10 * 60 * 1000) * 1_000_000n;
  const msg = {
    typeUrl: "/ibc.applications.transfer.v1.MsgTransfer",
    value: MsgTransfer.fromPartial({
      sourcePort: "transfer",
      sourceChannel: payload.sourceChannel,
      token: { denom: payload.denom, amount: payload.amountAtomic },
      sender: payload.from,
      receiver: payload.to,
      timeoutTimestamp: timeout,
      memo: "",
    }),
  };
  return registry.encodeTxBody({ messages: [msg], memo: "nexus-wallet" });
}

async function simulateGas(txBytes: Uint8Array): Promise<bigint | null> {
  try {
    const res = await fetchWithTimeout(`${CFG.rpcUrl}/cosmos/tx/v1beta1/simulate`, {
      method: "POST",
      timeoutMs: 8000,
      revalidate: 0,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ tx_bytes: toBase64(txBytes) }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { gas_info?: { gas_used?: string } };
    if (!data.gas_info?.gas_used) return null;
    const used = BigInt(data.gas_info.gas_used);
    if (used <= 0n) return null;
    return (used * GAS_ADJUSTMENT_NUM + GAS_ADJUSTMENT_DEN - 1n) / GAS_ADJUSTMENT_DEN;
  } catch {
    return null;
  }
}

export function cosmosAddressFromPubKey(pubkey: Uint8Array): string {
  const hashed = ripemd160(sha256(pubkey));
  return bech32.encode("cosmos", bech32.toWords(hashed));
}

function normalizeSignature(rHex: string, sHex: string): Uint8Array {
  const r = fromHex(rHex.padStart(64, "0"));
  let s = BigInt(`0x${sHex}`);
  if (s > SECP256K1_N / 2n) s = SECP256K1_N - s;
  const sBytes = fromHex(s.toString(16).padStart(64, "0"));
  if (r.length !== 32 || sBytes.length !== 32) {
    throw new Error("Cosmos signature is not 64 bytes");
  }
  const out = new Uint8Array(64);
  out.set(r, 0);
  out.set(sBytes, 32);
  return out;
}

async function walletIdForAddress(address: string): Promise<string> {
  const rows = await sql<{ provider_wallet_id: string | null }>(
    `select u.provider_wallet_id
     from wallet_accounts a
     join wallet_users u on u.id = a.user_id
     where a.address = $1 and a.chain = 'cosmos' and a.network = $2`,
    [address, CFG.network],
  );
  const walletId = rows[0]?.provider_wallet_id;
  if (!walletId) {
    throw new Error("No Nexus wallet is linked to this Cosmos address");
  }
  return walletId;
}

async function pubKeyForAddress(address: string): Promise<Uint8Array> {
  await walletIdForAddress(address);
  const pubkey = await mpcProvider.publicKeyFor(address, "cosmos");
  if (cosmosAddressFromPubKey(pubkey) !== address) {
    throw new Error("Nexus public key does not match the Cosmos address");
  }
  return pubkey;
}

async function assembleTx(input: {
  payload: CosmosUnsignedPayload;
  pubkey: Uint8Array | null;
  signature: Uint8Array | null;
  gasLimit: bigint;
  feeAtomic: bigint;
}): Promise<Uint8Array> {
  const account = await loadAccount(input.payload.from);
  const bodyBytes = encodeMessages(input.payload);
  const pubkey = input.pubkey ?? new Uint8Array(33);
  const authInfoBytes = makeAuthInfoBytes(
    [
      {
        pubkey: encodePubkey({
          type: "tendermint/PubKeySecp256k1",
          value: toBase64(pubkey),
        }),
        sequence: account.sequence,
      },
    ],
    [{ denom: "uatom", amount: input.feeAtomic.toString() }],
    Number(input.gasLimit),
    undefined,
    undefined,
  );
  const signDoc = makeSignDoc(
    bodyBytes,
    authInfoBytes,
    CHAIN_ID,
    account.accountNumber,
  );
  const signature = input.signature ?? new Uint8Array(64);
  return TxRaw.encode(
    TxRaw.fromPartial({
      bodyBytes: signDoc.bodyBytes,
      authInfoBytes: signDoc.authInfoBytes,
      signatures: [signature],
    }),
  ).finish();
}

export async function estimateCosmosFee(payload: CosmosUnsignedPayload): Promise<{
  feeAtomic: bigint;
  gasLimit: bigint;
  source: string;
}> {
  const price = await liveGasPrice();
  const dummy = await assembleTx({
    payload,
    pubkey: null,
    signature: null,
    gasLimit: FALLBACK_GAS,
    feeAtomic: feeFromGas(FALLBACK_GAS, price),
  });
  const simulated = await simulateGas(dummy);
  const gasLimit = simulated ?? FALLBACK_GAS;
  return {
    feeAtomic: feeFromGas(gasLimit, price),
    gasLimit,
    source: simulated
      ? `${price.source} + simulate`
      : `${price.source} (simulation unavailable; fee uses node minimum gas price and ${FALLBACK_GAS} gas)`,
  };
}

export async function assertCosmosSpend(payload: CosmosUnsignedPayload): Promise<void> {
  validateAddress("cosmos", payload.from);
  if (payload.kind === "bank") validateAddress("cosmos", payload.to);
  else {
    validateIbcReceiver(payload.to);
    if (!payload.sourceChannel) throw new Error("IBC channel required");
    const channel = await fetchTransferChannel(payload.sourceChannel);
    if (!channel.open) {
      throw new Error(`IBC channel ${payload.sourceChannel} is not open`);
    }
  }
  if (payload.from === payload.to) {
    throw new Error("Recipient cannot be the sender address");
  }
  const amount = BigInt(payload.amountAtomic);
  if (amount <= 0n) throw new Error("Amount must be greater than zero");
  const token = await fetchDenomBalance(payload.from, payload.denom);
  if (!token.available || token.atomic == null) {
    throw new Error(token.error || "Unable to read live token balance");
  }
  if (BigInt(token.atomic) < amount) {
    throw new Error("Insufficient token balance");
  }
  const fee = await estimateCosmosFee(payload);
  const atom = await fetchDenomBalance(payload.from, "uatom");
  if (!atom.available || atom.atomic == null) {
    throw new Error(atom.error || "Unable to read live ATOM balance");
  }
  const atomNeeded =
    payload.denom === "uatom" ? amount + fee.feeAtomic : fee.feeAtomic;
  if (BigInt(atom.atomic) < atomNeeded) {
    throw new Error("Insufficient ATOM for amount and network fee");
  }
}

export async function buildCosmosUnsigned(input: {
  from: string;
  to: string;
  amountAtomic: bigint;
  denom?: string;
  sourceChannel?: string;
}): Promise<{
  unsignedPayload: string;
  feeAtomic: string;
  feeDisplay: string;
  feeAsset: string;
  metadata: Record<string, unknown>;
}> {
  const payload: CosmosUnsignedPayload = {
    kind: input.sourceChannel ? "ibc" : "bank",
    chainId: CHAIN_ID,
    from: input.from,
    to: input.to,
    denom: input.denom?.trim() || "uatom",
    amountAtomic: input.amountAtomic.toString(),
    sourceChannel: input.sourceChannel,
  };
  await assertCosmosSpend(payload);
  const fee = await estimateCosmosFee(payload);
  return {
    unsignedPayload: JSON.stringify(payload),
    feeAtomic: fee.feeAtomic.toString(),
    feeDisplay: formatAtomic(fee.feeAtomic, 6),
    feeAsset: "ATOM",
    metadata: { gasLimit: fee.gasLimit.toString(), source: fee.source, kind: payload.kind },
  };
}

export async function signAndBroadcastCosmos(
  from: string,
  unsignedPayload: string,
): Promise<{ txHash: string; source: string }> {
  const payload = parseCosmosPayload(unsignedPayload);
  if (payload.from !== from) throw new Error("Cosmos sender mismatch");
  await assertCosmosSpend(payload);
  const pubkey = await pubKeyForAddress(from);
  const fee = await estimateCosmosFee(payload);
  const account = await loadAccount(from);
  const bodyBytes = encodeMessages(payload);
  const authInfoBytes = makeAuthInfoBytes(
    [
      {
        pubkey: encodePubkey({
          type: "tendermint/PubKeySecp256k1",
          value: toBase64(pubkey),
        }),
        sequence: account.sequence,
      },
    ],
    [{ denom: "uatom", amount: fee.feeAtomic.toString() }],
    Number(fee.gasLimit),
    undefined,
    undefined,
  );
  const signBytes = makeSignBytes(
    makeSignDoc(bodyBytes, authInfoBytes, CHAIN_ID, account.accountNumber),
  );
  const signed = await mpcProvider.signRawPayload({
    signWith: from,
    payload: toHex(signBytes),
    encoding: "PAYLOAD_ENCODING_HEXADECIMAL",
    hashFunction: "HASH_FUNCTION_SHA256",
  });
  const txBytes = TxRaw.encode(
    TxRaw.fromPartial({
      bodyBytes,
      authInfoBytes,
      signatures: [normalizeSignature(signed.r, signed.s)],
    }),
  ).finish();
  return broadcastCosmosTx(toBase64(txBytes));
}

export async function broadcastCosmosTx(
  signedTransaction: string,
): Promise<{ txHash: string; source: string }> {
  const trimmed = signedTransaction.trim();
  const bytes = /^[0-9a-fA-F]+$/.test(trimmed)
    ? fromHex(trimmed)
    : fromBase64(trimmed);
  const source = `${CFG.rpcUrl}/cosmos/tx/v1beta1/txs`;
  const res = await fetchWithTimeout(source, {
    method: "POST",
    timeoutMs: 12000,
    revalidate: 0,
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      tx_bytes: toBase64(bytes),
      mode: "BROADCAST_MODE_SYNC",
    }),
  });
  const data = (await res.json()) as {
    tx_response?: { code?: number; txhash?: string; raw_log?: string };
    message?: string;
  };
  if (!res.ok || !data.tx_response?.txhash) {
    throw new Error(data.message || data.tx_response?.raw_log || "Cosmos broadcast failed");
  }
  if ((data.tx_response.code ?? 0) !== 0) {
    throw new Error(data.tx_response.raw_log || "Cosmos transaction rejected");
  }
  return { txHash: data.tx_response.txhash, source };
}
