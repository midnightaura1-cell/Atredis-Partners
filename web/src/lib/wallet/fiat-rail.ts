/**
 * Stripe ACH rail for manual bank verification and deposits.
 * Secret keys stay on the server. Account numbers are sent only to Stripe
 * and are never written to logs or API responses.
 */
import { fetchWithTimeout } from "../http";

const STRIPE_API = "https://api.stripe.com/v1";

export type StripeMicrodepositType = "amounts" | "descriptor_code";

export type StripeBankSetup = {
  customerId: string;
  paymentMethodId: string;
  setupIntentId: string;
  status: string;
  microdepositType: StripeMicrodepositType | null;
  arrivalAt: string | null;
};

export type StripePayment = {
  id: string;
  status: string;
};

export function stripeSecretKey(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (key.startsWith("sk_test_") || key.startsWith("sk_live_")) return key;
  return "";
}

export function fiatRailReady(): boolean {
  return stripeSecretKey() !== "";
}

export function stripePublishableKey(): string {
  const key =
    process.env.STRIPE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ||
    "";
  if (key.startsWith("pk_test_") || key.startsWith("pk_live_")) return key;
  return "";
}

export function instantBankReady(): boolean {
  return fiatRailReady() && stripePublishableKey() !== "";
}

function formBody(fields: Record<string, string>, repeated?: Array<[string, string]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) params.set(key, value);
  for (const [key, value] of repeated ?? []) params.append(key, value);
  return params.toString();
}

async function stripeRequest(
  method: "GET" | "POST",
  path: string,
  fields?: Record<string, string>,
  repeated?: Array<[string, string]>,
): Promise<Record<string, unknown>> {
  const key = stripeSecretKey();
  if (!key) throw new Error("Bank rail is not configured");
  const res = await fetchWithTimeout(`${STRIPE_API}${path}`, {
    method,
    timeoutMs: 15000,
    revalidate: 0,
    cache: "no-store",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: method === "POST" ? formBody(fields ?? {}, repeated) : undefined,
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = {};
  }
  if (!res.ok) {
    const err = parsed.error as { message?: string } | undefined;
    throw new Error(err?.message || `Bank rail request failed HTTP ${res.status}`);
  }
  return parsed;
}

function microdepositType(intent: Record<string, unknown>): StripeMicrodepositType | null {
  const next = intent.next_action as
    | { type?: string; verify_with_microdeposits?: { microdeposit_type?: string } }
    | undefined;
  const type = next?.verify_with_microdeposits?.microdeposit_type;
  if (type === "amounts" || type === "descriptor_code") return type;
  return null;
}

function arrivalAt(intent: Record<string, unknown>): string | null {
  const next = intent.next_action as
    | { verify_with_microdeposits?: { arrival_date?: number } }
    | undefined;
  const arrival = next?.verify_with_microdeposits?.arrival_date;
  if (!arrival) return null;
  return new Date(arrival * 1000).toISOString();
}

export async function startStripeMicrodeposits(input: {
  email: string;
  holderName: string;
  accountType: "checking" | "savings";
  routingNumber: string;
  accountNumber: string;
  ip: string;
  userAgent: string;
}): Promise<StripeBankSetup> {
  const customer = await stripeRequest("POST", "/customers", {
    email: input.email,
    name: input.holderName,
  });
  const customerId = String(customer.id ?? "");
  if (!customerId.startsWith("cus_")) {
    throw new Error("Bank rail did not create a customer");
  }

  const method = await stripeRequest("POST", "/payment_methods", {
    type: "us_bank_account",
    "billing_details[name]": input.holderName,
    "billing_details[email]": input.email,
    "us_bank_account[account_holder_type]": "individual",
    "us_bank_account[account_type]": input.accountType,
    "us_bank_account[routing_number]": input.routingNumber,
    "us_bank_account[account_number]": input.accountNumber,
  });
  const paymentMethodId = String(method.id ?? "");
  if (!paymentMethodId.startsWith("pm_")) {
    throw new Error("Bank rail did not create a bank account");
  }

  const intent = await stripeRequest("POST", "/setup_intents", {
    customer: customerId,
    payment_method: paymentMethodId,
    "payment_method_types[0]": "us_bank_account",
    "payment_method_options[us_bank_account][verification_method]": "microdeposits",
    confirm: "true",
    "mandate_data[customer_acceptance][type]": "online",
    "mandate_data[customer_acceptance][accepted_at]": String(Math.floor(Date.now() / 1000)),
    "mandate_data[customer_acceptance][online][ip_address]": input.ip,
    "mandate_data[customer_acceptance][online][user_agent]": input.userAgent,
  });
  const setupIntentId = String(intent.id ?? "");
  if (!setupIntentId.startsWith("seti_")) {
    throw new Error("Bank rail did not start bank verification");
  }
  const status = String(intent.status ?? "");
  if (status !== "requires_action" && status !== "succeeded") {
    throw new Error("Bank rail did not send micro-deposits");
  }
  if (status === "requires_action" && intent.next_action && (intent.next_action as { type?: string }).type !== "verify_with_microdeposits") {
    throw new Error("Bank rail asked for a verification step this page does not support");
  }
  return {
    customerId,
    paymentMethodId,
    setupIntentId,
    status,
    microdepositType: microdepositType(intent),
    arrivalAt: arrivalAt(intent),
  };
}

export async function verifyStripeMicrodeposits(input: {
  setupIntentId: string;
  amountsCents?: [number, number];
  descriptorCode?: string;
}): Promise<string> {
  const fields: Record<string, string> = {};
  const repeated: Array<[string, string]> = [];
  if (input.descriptorCode) {
    fields.descriptor_code = input.descriptorCode;
  } else if (input.amountsCents) {
    repeated.push(["amounts[]", String(input.amountsCents[0])]);
    repeated.push(["amounts[]", String(input.amountsCents[1])]);
  } else {
    throw new Error("Enter the micro-deposit amounts or the descriptor code");
  }
  const intent = await stripeRequest(
    "POST",
    `/setup_intents/${encodeURIComponent(input.setupIntentId)}/verify_microdeposits`,
    fields,
    repeated,
  );
  return String(intent.status ?? "");
}

export async function createStripeAchDeposit(input: {
  customerId: string;
  paymentMethodId: string;
  amountCents: number;
  idempotencyKey: string;
}): Promise<StripePayment> {
  const key = stripeSecretKey();
  if (!key) throw new Error("Bank rail is not configured");
  const res = await fetchWithTimeout(`${STRIPE_API}/payment_intents`, {
    method: "POST",
    timeoutMs: 15000,
    revalidate: 0,
    cache: "no-store",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
      "idempotency-key": input.idempotencyKey,
    },
    body: formBody({
      amount: String(input.amountCents),
      currency: "usd",
      customer: input.customerId,
      payment_method: input.paymentMethodId,
      "payment_method_types[0]": "us_bank_account",
      confirm: "true",
      off_session: "true",
    }),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = {};
  }
  if (!res.ok) {
    const err = parsed.error as { message?: string } | undefined;
    throw new Error(err?.message || `Bank deposit failed HTTP ${res.status}`);
  }
  const id = String(parsed.id ?? "");
  if (!id.startsWith("pi_")) throw new Error("Bank rail returned no deposit");
  return { id, status: String(parsed.status ?? "") };
}

export async function readStripePayment(paymentIntentId: string): Promise<StripePayment> {
  const intent = await stripeRequest(
    "GET",
    `/payment_intents/${encodeURIComponent(paymentIntentId)}`,
  );
  return { id: String(intent.id ?? paymentIntentId), status: String(intent.status ?? "") };
}

export async function createStripeCustomer(input: {
  email: string;
  holderName: string;
  userId: string;
}): Promise<string> {
  const customer = await stripeRequest("POST", "/customers", {
    email: input.email,
    name: input.holderName,
    "metadata[nexus_user_id]": input.userId,
  });
  const customerId = String(customer.id ?? "");
  if (!customerId.startsWith("cus_")) {
    throw new Error("Bank rail did not create a customer");
  }
  return customerId;
}

export async function createInstantSetupIntent(input: {
  customerId: string;
  userId: string;
}): Promise<{ setupIntentId: string; clientSecret: string }> {
  const intent = await stripeRequest(
    "POST",
    "/setup_intents",
    {
      customer: input.customerId,
      "payment_method_types[0]": "us_bank_account",
      "payment_method_options[us_bank_account][verification_method]": "automatic",
      "payment_method_options[us_bank_account][financial_connections][permissions][0]":
        "payment_method",
      "metadata[nexus_user_id]": input.userId,
    },
  );
  const setupIntentId = String(intent.id ?? "");
  const clientSecret = String(intent.client_secret ?? "");
  if (!setupIntentId.startsWith("seti_") || !clientSecret.startsWith(`${setupIntentId}_secret_`)) {
    throw new Error("Bank rail did not start instant bank connect");
  }
  return { setupIntentId, clientSecret };
}

export type StripeSetupSnapshot = {
  id: string;
  status: string;
  customerId: string;
  userId: string;
  paymentMethodId: string | null;
  accountLast4: string | null;
  routingLast4: string | null;
  accountType: string | null;
  holderName: string | null;
  microdepositType: StripeMicrodepositType | null;
  arrivalAt: string | null;
};

export async function readStripeSetupIntent(setupIntentId: string): Promise<StripeSetupSnapshot> {
  const intent = await stripeRequest(
    "GET",
    `/setup_intents/${encodeURIComponent(setupIntentId)}?expand[]=payment_method`,
  );
  let paymentMethod = intent.payment_method;
  if (typeof paymentMethod === "string" && paymentMethod.startsWith("pm_")) {
    paymentMethod = await stripeRequest(
      "GET",
      `/payment_methods/${encodeURIComponent(paymentMethod)}`,
    );
  }
  const method =
    paymentMethod && typeof paymentMethod === "object"
      ? (paymentMethod as Record<string, unknown>)
      : null;
  const bank =
    method?.us_bank_account && typeof method.us_bank_account === "object"
      ? (method.us_bank_account as Record<string, unknown>)
      : null;
  const billing =
    method?.billing_details && typeof method.billing_details === "object"
      ? (method.billing_details as Record<string, unknown>)
      : null;
  const metadata =
    intent.metadata && typeof intent.metadata === "object"
      ? (intent.metadata as Record<string, unknown>)
      : {};
  const routing = typeof bank?.routing_number === "string" ? bank.routing_number : "";
  return {
    id: String(intent.id ?? setupIntentId),
    status: String(intent.status ?? ""),
    customerId: String(intent.customer ?? ""),
    userId: String(metadata.nexus_user_id ?? ""),
    paymentMethodId: method ? String(method.id ?? "") || null : typeof paymentMethod === "string" ? paymentMethod : null,
    accountLast4: typeof bank?.last4 === "string" ? bank.last4 : null,
    routingLast4: routing.length >= 4 ? routing.slice(-4) : null,
    accountType: typeof bank?.account_type === "string" ? bank.account_type : null,
    holderName: typeof billing?.name === "string" ? billing.name : null,
    microdepositType: microdepositType(intent),
    arrivalAt: arrivalAt(intent),
  };
}
