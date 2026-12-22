/**
 * Nexus fiat account.
 * Manual bank details are encrypted at rest. Micro-deposits, verification,
 * and fiat deposits happen only through the configured bank rail.
 * A fiat balance rises only after that rail reports the deposit settled.
 * Buying crypto from fiat stays closed until a venue can spend settled fiat
 * and deliver coins to the wallet. Nothing is credited from a form entry.
 */
import { createCipheriv, randomBytes } from "node:crypto";
import { sql } from "../db";
import type { WalletUser } from "./auth";
import { writeAudit } from "./audit";
import type { WalletChain } from "./config";
import { getOrCreateRuntimeSecret, newId } from "./crypto";
import {
  createInstantSetupIntent,
  createStripeAchDeposit,
  createStripeCustomer,
  fiatRailReady,
  instantBankReady,
  readStripePayment,
  readStripeSetupIntent,
  startStripeMicrodeposits,
  stripePublishableKey,
  verifyStripeMicrodeposits,
} from "./fiat-rail";
import { listUserAccounts } from "./portfolio";

export type FiatBankStatus =
  | "none"
  | "awaiting_microdeposits"
  | "verified"
  | "failed";

export type FiatPublicState = {
  railReady: boolean;
  instantReady: boolean;
  railNote: string;
  availableUsd: string;
  pendingUsd: string;
  bank: {
    status: FiatBankStatus;
    holderName: string | null;
    accountType: string | null;
    accountLast4: string | null;
    routingLast4: string | null;
    microdepositType: string | null;
    arrivalAt: string | null;
    error: string | null;
  };
  deposits: Array<{
    id: string;
    amountUsd: string;
    status: string;
    createdAt: string;
  }>;
  buyNote: string;
};

const BUY_NOTE =
  "Buying crypto from the fiat balance stays closed. Nexus has no venue that can spend settled fiat and deliver coins to this wallet, so a buy does not charge the fiat balance or change a crypto balance.";

export function routingNumberValid(routing: string): boolean {
  if (!/^\d{9}$/.test(routing)) return false;
  const digits = routing.split("").map(Number);
  const checksum =
    3 * (digits[0] + digits[3] + digits[6]) +
    7 * (digits[1] + digits[4] + digits[7]) +
    (digits[2] + digits[5] + digits[8]);
  return checksum % 10 === 0;
}

export function accountNumberValid(account: string): boolean {
  return /^\d{4,17}$/.test(account);
}

export function parseUsdToCents(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new Error("Enter a USD amount with up to 2 decimal places");
  }
  const [dollars, fraction = ""] = trimmed.split(".");
  const cents = Number(dollars) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new Error("Amount must be a positive number");
  }
  return cents;
}

export function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function parseMicrodepositCents(value: string): number {
  const cents = parseUsdToCents(value.startsWith(".") ? `0${value}` : value);
  if (cents < 1 || cents > 99) {
    throw new Error("Each micro-deposit amount must be between $0.01 and $0.99");
  }
  return cents;
}

export function descriptorCodeValid(code: string): boolean {
  return /^SM[A-Z0-9]{4}$/i.test(code.trim());
}

function encryptionKey(secretHex: string): Buffer {
  const key = Buffer.from(secretHex, "hex");
  if (key.length !== 32) throw new Error("Fiat encryption key is invalid");
  return key;
}

function encryptBank(plaintext: string, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("hex"),
    iv: iv.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
  };
}

type BankRow = {
  id: string;
  holder_name: string;
  account_type: string;
  account_last4: string;
  routing_last4: string;
  ciphertext: string;
  iv: string;
  auth_tag: string;
  status: string;
  provider_customer_id: string | null;
  provider_payment_method_id: string | null;
  provider_setup_id: string | null;
  microdeposit_type: string | null;
  arrival_at: string | null;
  verify_attempts: number;
  last_error: string | null;
};

async function bankRow(userId: string): Promise<BankRow | null> {
  const rows = await sql<BankRow>(
    `select id, holder_name, account_type, account_last4, routing_last4,
            ciphertext, iv, auth_tag, status, provider_customer_id,
            provider_payment_method_id, provider_setup_id, microdeposit_type,
            arrival_at::text, verify_attempts, last_error
     from fiat_bank_accounts where user_id = $1`,
    [userId],
  );
  return rows[0] ?? null;
}

async function refreshPendingDeposits(userId: string): Promise<void> {
  if (!fiatRailReady()) return;
  const pending = await sql<{ id: string; provider_ref: string | null }>(
    `select id, provider_ref from fiat_ledger
     where user_id = $1 and kind = 'deposit' and status = 'pending'`,
    [userId],
  );
  for (const row of pending) {
    if (!row.provider_ref) continue;
    const payment = await readStripePayment(row.provider_ref);
    if (payment.status === "succeeded") {
      await sql(
        `update fiat_ledger set status = 'settled', updated_at = NOW(),
                note = 'Bank rail reported the deposit settled'
         where id = $1 and status = 'pending'`,
        [row.id],
      );
    } else if (
      payment.status === "canceled" ||
      payment.status === "requires_payment_method"
    ) {
      await sql(
        `update fiat_ledger set status = 'failed', updated_at = NOW(),
                note = 'Bank rail reported the deposit failed'
         where id = $1 and status = 'pending'`,
        [row.id],
      );
    }
  }
}

async function balances(userId: string): Promise<{ available: number; pending: number }> {
  const rows = await sql<{ status: string; total: string }>(
    `select status, coalesce(sum(amount_cents), 0)::text as total
     from fiat_ledger
     where user_id = $1 and kind = 'deposit' and status in ('pending', 'settled')
     group by status`,
    [userId],
  );
  let available = 0;
  let pending = 0;
  for (const row of rows) {
    const total = Number(row.total);
    if (row.status === "settled") available = total;
    if (row.status === "pending") pending = total;
  }
  return { available, pending };
}

export async function getFiatState(user: WalletUser): Promise<FiatPublicState> {
  await refreshPendingDeposits(user.id);
  const bank = await bankRow(user.id);
  const money = await balances(user.id);
  const deposits = await sql<{
    id: string;
    amount_cents: number;
    status: string;
    created_at: string;
  }>(
    `select id, amount_cents, status, created_at::text
     from fiat_ledger
     where user_id = $1 and kind = 'deposit'
     order by created_at desc
     limit 8`,
    [user.id],
  );
  const railReady = fiatRailReady();
  const instantReady = instantBankReady();
  return {
    railReady,
    instantReady,
    railNote: instantReady
      ? "Instant connect uses Stripe Financial Connections. You sign in to the bank, and a supported account can be verified during that step. Manual micro-deposits are the fallback and usually take 1 to 2 business days. A fiat deposit stays pending until Stripe reports it settled, which Stripe says typically takes about 4 business days."
      : railReady
        ? "The Stripe secret key is set, but instant connect also needs the Stripe publishable key. Manual micro-deposits are not instant and usually take 1 to 2 business days. A fiat deposit stays pending until Stripe reports it settled."
        : "No bank rail is configured, so Nexus cannot instantly connect a bank, send micro-deposits, or pull a fiat deposit. The fiat balance stays $0.00.",
    availableUsd: formatCents(money.available),
    pendingUsd: formatCents(money.pending),
    bank: {
      status: (bank?.status as FiatBankStatus | undefined) ?? "none",
      holderName: bank?.holder_name ?? null,
      accountType: bank?.account_type ?? null,
      accountLast4: bank?.account_last4 ?? null,
      routingLast4: bank?.routing_last4 ?? null,
      microdepositType: bank?.microdeposit_type ?? null,
      arrivalAt: bank?.arrival_at ?? null,
      error: bank?.last_error ?? null,
    },
    deposits: deposits.map((row) => ({
      id: row.id,
      amountUsd: formatCents(Number(row.amount_cents)),
      status: row.status,
      createdAt: row.created_at,
    })),
    buyNote: BUY_NOTE,
  };
}

export async function connectBankAndSendMicrodeposits(input: {
  user: WalletUser;
  holderName: string;
  accountType: string;
  routingNumber: string;
  accountNumber: string;
  authorized: boolean;
  ip: string | null;
  userAgent: string | null;
}): Promise<FiatPublicState> {
  if (!input.authorized) {
    throw new Error("Authorize the bank connection before micro-deposits can be sent");
  }
  const holderName = input.holderName.trim();
  if (holderName.length < 2 || holderName.length > 80) {
    throw new Error("Enter the account holder name");
  }
  if (input.accountType !== "checking" && input.accountType !== "savings") {
    throw new Error("Account type must be checking or savings");
  }
  const routingNumber = input.routingNumber.replace(/\s/g, "");
  const accountNumber = input.accountNumber.replace(/\s/g, "");
  if (!routingNumberValid(routingNumber)) {
    throw new Error("Enter a valid 9-digit routing number");
  }
  if (!accountNumberValid(accountNumber)) {
    throw new Error("Enter a valid account number");
  }
  if (!fiatRailReady()) {
    throw new Error(
      "Micro-deposits were not sent. No bank rail is configured, so this account is not connected and the fiat balance is unchanged.",
    );
  }
  if (!input.ip || !input.userAgent) {
    throw new Error("Bank authorization needs the request origin");
  }

  const existing = await bankRow(input.user.id);
  if (existing?.status === "verified" || existing?.status === "awaiting_microdeposits") {
    throw new Error("Disconnect the current bank account before connecting another");
  }

  const setup = await startStripeMicrodeposits({
    email: input.user.email,
    holderName,
    accountType: input.accountType,
    routingNumber,
    accountNumber,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  const secret = await getOrCreateRuntimeSecret("fiat_encryption_key");
  const encrypted = encryptBank(
    JSON.stringify({ routingNumber, accountNumber }),
    encryptionKey(secret),
  );
  const status = setup.status === "succeeded" ? "verified" : "awaiting_microdeposits";
  await sql(`delete from fiat_bank_accounts where user_id = $1`, [input.user.id]);
  await sql(
    `insert into fiat_bank_accounts (
       id, user_id, holder_name, account_type, account_last4, routing_last4,
       ciphertext, iv, auth_tag, status, provider, provider_customer_id,
       provider_payment_method_id, provider_setup_id, microdeposit_type,
       arrival_at, verified_at, updated_at
     ) values (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'stripe', $11, $12, $13, $14,
       $15, case when $10 = 'verified' then NOW() else null end, NOW()
     )`,
    [
      newId("bnk"),
      input.user.id,
      holderName,
      input.accountType,
      accountNumber.slice(-4),
      routingNumber.slice(-4),
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.authTag,
      status,
      setup.customerId,
      setup.paymentMethodId,
      setup.setupIntentId,
      setup.microdepositType,
      setup.arrivalAt,
    ],
  );
  await writeAudit({
    userId: input.user.id,
    action: "fiat_bank_microdeposits",
    detail: {
      accountLast4: accountNumber.slice(-4),
      status,
      microdepositType: setup.microdepositType,
    },
    ip: input.ip,
  });
  return getFiatState(input.user);
}

export async function verifyBankMicrodeposits(input: {
  user: WalletUser;
  amountOne?: string;
  amountTwo?: string;
  descriptorCode?: string;
  authorized: boolean;
  ip?: string | null;
}): Promise<FiatPublicState> {
  if (!input.authorized) {
    throw new Error("Authorize verification before the bank account can be connected");
  }
  if (!fiatRailReady()) {
    throw new Error("Verification is closed because no bank rail sent micro-deposits");
  }
  const bank = await bankRow(input.user.id);
  if (!bank || bank.status !== "awaiting_microdeposits" || !bank.provider_setup_id) {
    throw new Error("No micro-deposits are waiting for verification");
  }
  if (bank.verify_attempts >= 3 && bank.microdeposit_type === "amounts") {
    throw new Error("Too many verification attempts");
  }

  let status = "";
  if (bank.microdeposit_type === "descriptor_code") {
    const code = (input.descriptorCode ?? "").trim().toUpperCase();
    if (!descriptorCodeValid(code)) {
      throw new Error("Enter the 6-character code that starts with SM");
    }
    status = await verifyStripeMicrodeposits({
      setupIntentId: bank.provider_setup_id,
      descriptorCode: code,
    });
  } else {
    if (!input.amountOne || !input.amountTwo) {
      throw new Error("Enter both micro-deposit amounts");
    }
    status = await verifyStripeMicrodeposits({
      setupIntentId: bank.provider_setup_id,
      amountsCents: [
        parseMicrodepositCents(input.amountOne),
        parseMicrodepositCents(input.amountTwo),
      ],
    });
  }

  if (status !== "succeeded") {
    await sql(
      `update fiat_bank_accounts
       set verify_attempts = verify_attempts + 1,
           last_error = 'Micro-deposit verification did not succeed',
           updated_at = NOW()
       where user_id = $1`,
      [input.user.id],
    );
    throw new Error("Micro-deposit verification did not succeed");
  }

  await sql(
    `update fiat_bank_accounts
     set status = 'verified', verified_at = NOW(), last_error = null, updated_at = NOW()
     where user_id = $1`,
    [input.user.id],
  );
  await writeAudit({
    userId: input.user.id,
    action: "fiat_bank_verified",
    detail: { accountLast4: bank.account_last4 },
    ip: input.ip,
  });
  return getFiatState(input.user);
}

export async function depositFiat(input: {
  user: WalletUser;
  amount: string;
  authorized: boolean;
  ip?: string | null;
}): Promise<FiatPublicState> {
  if (!input.authorized) {
    throw new Error("Authorize the deposit before the bank can be debited");
  }
  if (!fiatRailReady()) {
    throw new Error("Fiat deposit is closed because no bank rail is configured. The balance is unchanged.");
  }
  const bank = await bankRow(input.user.id);
  if (
    !bank ||
    bank.status !== "verified" ||
    !bank.provider_customer_id ||
    !bank.provider_payment_method_id
  ) {
    throw new Error("Verify the bank account before depositing fiat");
  }
  const amountCents = parseUsdToCents(input.amount);
  if (amountCents < 100) throw new Error("Minimum fiat deposit is $1.00");
  if (amountCents > 50000) throw new Error("Fiat deposit is limited to $500.00");

  const ledgerId = newId("fiat");
  const payment = await createStripeAchDeposit({
    customerId: bank.provider_customer_id,
    paymentMethodId: bank.provider_payment_method_id,
    amountCents,
    idempotencyKey: ledgerId,
  });
  const settled = payment.status === "succeeded";
  await sql(
    `insert into fiat_ledger (
       id, user_id, kind, amount_cents, status, provider, provider_ref, note
     ) values ($1, $2, 'deposit', $3, $4, 'stripe', $5, $6)`,
    [
      ledgerId,
      input.user.id,
      amountCents,
      settled ? "settled" : payment.status === "processing" ? "pending" : "failed",
      payment.id,
      settled
        ? "Bank rail reported the deposit settled"
        : "Bank deposit submitted. The fiat balance changes only after the rail reports it settled.",
    ],
  );
  if (!settled && payment.status !== "processing") {
    throw new Error("Bank rail did not accept the fiat deposit. The balance is unchanged.");
  }
  await writeAudit({
    userId: input.user.id,
    action: "fiat_deposit",
    detail: { amountCents, status: payment.status },
    ip: input.ip,
  });
  return getFiatState(input.user);
}

export async function buyCryptoFromFiat(input: {
  user: WalletUser;
  chain: WalletChain;
  amount: string;
  authorized: boolean;
}): Promise<{ state: FiatPublicState; available: false; error: string; address: string | null }> {
  if (!input.authorized) {
    throw new Error("Authorize the purchase before it can be reviewed");
  }
  const amountCents = parseUsdToCents(input.amount);
  const state = await getFiatState(input.user);
  const accounts = await listUserAccounts(input.user.id);
  const address = accounts.find((row) => row.chain === input.chain)?.address ?? null;
  if (Number(state.availableUsd) * 100 < amountCents) {
    return {
      state,
      available: false,
      address,
      error: "Settled fiat balance is too low. The fiat balance was not charged.",
    };
  }
  return {
    state,
    available: false,
    address,
    error: BUY_NOTE,
  };
}

export async function startInstantBankConnect(input: {
  user: WalletUser;
  holderName: string;
  authorized: boolean;
}): Promise<{ clientSecret: string; publishableKey: string; setupIntentId: string }> {
  if (!input.authorized) {
    throw new Error("Authorize the bank connection before instant connect can start");
  }
  const holderName = input.holderName.trim();
  if (holderName.length < 2 || holderName.length > 80) {
    throw new Error("Enter the account holder name");
  }
  if (!instantBankReady()) {
    throw new Error(
      "Instant bank connect is unavailable. Stripe keys are not configured, so the bank was not connected and the fiat balance is unchanged.",
    );
  }
  const existing = await bankRow(input.user.id);
  if (existing?.status === "verified" || existing?.status === "awaiting_microdeposits") {
    throw new Error("Disconnect the current bank account before connecting another");
  }
  const customerId = await createStripeCustomer({
    email: input.user.email,
    holderName,
    userId: input.user.id,
  });
  const setup = await createInstantSetupIntent({
    customerId,
    userId: input.user.id,
  });
  await sql(
    `insert into fiat_instant_setups (user_id, customer_id, setup_intent_id, holder_name)
     values ($1, $2, $3, $4)
     on conflict (user_id) do update set
       customer_id = excluded.customer_id,
       setup_intent_id = excluded.setup_intent_id,
       holder_name = excluded.holder_name,
       created_at = NOW()`,
    [input.user.id, customerId, setup.setupIntentId, holderName],
  );
  return {
    clientSecret: setup.clientSecret,
    publishableKey: stripePublishableKey(),
    setupIntentId: setup.setupIntentId,
  };
}

export async function completeInstantBankConnect(input: {
  user: WalletUser;
  setupIntentId: string;
  authorized: boolean;
  ip?: string | null;
}): Promise<FiatPublicState> {
  if (!input.authorized) {
    throw new Error("Authorize the bank connection before it can be saved");
  }
  if (!instantBankReady()) {
    throw new Error("Instant bank connect is unavailable. The bank was not connected.");
  }
  const pending = await sql<{
    customer_id: string;
    setup_intent_id: string;
    holder_name: string;
  }>(
    `select customer_id, setup_intent_id, holder_name
     from fiat_instant_setups where user_id = $1`,
    [input.user.id],
  );
  const session = pending[0];
  if (!session || session.setup_intent_id !== input.setupIntentId) {
    throw new Error("No instant bank connect is waiting to finish");
  }
  const snapshot = await readStripeSetupIntent(session.setup_intent_id);
  if (snapshot.customerId !== session.customer_id || snapshot.userId !== input.user.id) {
    throw new Error("Instant bank connect did not match this account");
  }
  if (!snapshot.paymentMethodId || !snapshot.accountLast4) {
    throw new Error("Instant bank connect did not return a verified bank account");
  }

  let status: "verified" | "awaiting_microdeposits";
  if (snapshot.status === "succeeded") status = "verified";
  else if (snapshot.status === "requires_action" && snapshot.microdepositType) {
    status = "awaiting_microdeposits";
  } else {
    throw new Error("Bank account was not verified. The fiat balance is unchanged.");
  }

  const secret = await getOrCreateRuntimeSecret("fiat_encryption_key");
  const encrypted = encryptBank(
    JSON.stringify({ paymentMethodId: snapshot.paymentMethodId }),
    encryptionKey(secret),
  );
  await sql(`delete from fiat_bank_accounts where user_id = $1`, [input.user.id]);
  await sql(
    `insert into fiat_bank_accounts (
       id, user_id, holder_name, account_type, account_last4, routing_last4,
       ciphertext, iv, auth_tag, status, provider, provider_customer_id,
       provider_payment_method_id, provider_setup_id, microdeposit_type,
       arrival_at, verified_at, updated_at
     ) values (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'stripe', $11, $12, $13, $14,
       $15, case when $10 = 'verified' then NOW() else null end, NOW()
     )`,
    [
      newId("bnk"),
      input.user.id,
      snapshot.holderName || session.holder_name,
      snapshot.accountType === "savings" ? "savings" : "checking",
      snapshot.accountLast4,
      snapshot.routingLast4 ?? "link",
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.authTag,
      status,
      session.customer_id,
      snapshot.paymentMethodId,
      session.setup_intent_id,
      snapshot.microdepositType,
      snapshot.arrivalAt,
    ],
  );
  await sql(`delete from fiat_instant_setups where user_id = $1`, [input.user.id]);
  await writeAudit({
    userId: input.user.id,
    action: status === "verified" ? "fiat_bank_instant_verified" : "fiat_bank_microdeposits",
    detail: { accountLast4: snapshot.accountLast4, status },
    ip: input.ip,
  });
  return getFiatState(input.user);
}

export async function disconnectBank(user: WalletUser): Promise<FiatPublicState> {
  await sql(`delete from fiat_instant_setups where user_id = $1`, [user.id]);
  await sql(`delete from fiat_bank_accounts where user_id = $1`, [user.id]);
  await writeAudit({
    userId: user.id,
    action: "fiat_bank_disconnected",
    detail: {},
  });
  return getFiatState(user);
}
