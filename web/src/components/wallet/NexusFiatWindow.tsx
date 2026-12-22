"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type User = { id: string; email: string };

type FiatState = {
  railReady: boolean;
  instantReady: boolean;
  railNote: string;
  availableUsd: string;
  pendingUsd: string;
  bank: {
    status: string;
    holderName: string | null;
    accountType: string | null;
    accountLast4: string | null;
    routingLast4: string | null;
    microdepositType: string | null;
    arrivalAt: string | null;
    error: string | null;
  };
  deposits: Array<{ id: string; amountUsd: string; status: string; createdAt: string }>;
  buyNote: string;
};

type StripeBankResult = {
  error?: { message?: string };
  setupIntent?: { id?: string; status?: string };
};

type StripeClient = {
  collectBankAccountForSetup: (input: {
    clientSecret: string;
    params: {
      payment_method_type: "us_bank_account";
      payment_method_data: { billing_details: { name: string; email: string } };
    };
  }) => Promise<StripeBankResult>;
  confirmUsBankAccountSetup: (clientSecret: string) => Promise<StripeBankResult>;
};

function loadStripeJs(): Promise<(key: string) => StripeClient> {
  const existing = (window as unknown as { Stripe?: (key: string) => StripeClient }).Stripe;
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.stripe.com/v3/";
    script.async = true;
    script.onload = () => {
      const loaded = (window as unknown as { Stripe?: (key: string) => StripeClient }).Stripe;
      if (!loaded) reject(new Error("Stripe.js did not load"));
      else resolve(loaded);
    };
    script.onerror = () => reject(new Error("Stripe.js did not load"));
    document.head.appendChild(script);
  });
}

const CHAINS = [
  { id: "bitcoin", label: "Bitcoin" },
  { id: "ethereum", label: "Ethereum" },
  { id: "solana", label: "Solana" },
  { id: "cosmos", label: "Cosmos" },
] as const;

export function NexusFiatWindow() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [state, setState] = useState<FiatState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [holderName, setHolderName] = useState("");
  const [accountType, setAccountType] = useState("checking");
  const [routingNumber, setRoutingNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [connectAuthorized, setConnectAuthorized] = useState(false);
  const [instantAuthorized, setInstantAuthorized] = useState(false);
  const [amountOne, setAmountOne] = useState("");
  const [amountTwo, setAmountTwo] = useState("");
  const [descriptorCode, setDescriptorCode] = useState("");
  const [verifyAuthorized, setVerifyAuthorized] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositAuthorized, setDepositAuthorized] = useState(false);
  const [buyChain, setBuyChain] = useState<(typeof CHAINS)[number]["id"]>("bitcoin");
  const [buyAmount, setBuyAmount] = useState("");
  const [buyAuthorized, setBuyAuthorized] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const me = await fetch("/api/wallet/me", { cache: "no-store" });
      if (!me.ok) {
        setUser(null);
        setState(null);
        return;
      }
      const meJson = await me.json();
      setUser(meJson.user);
      const fiat = await fetch("/api/wallet/fiat", { cache: "no-store" });
      const json = await fiat.json();
      if (!fiat.ok) {
        setError(json.error || "Fiat account unavailable");
        return;
      }
      setState(json.state);
    } finally {
      setSessionReady(true);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(mode === "register" ? "/api/wallet/register" : "/api/wallet/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sign in failed");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  async function post(path: string, body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Request failed");
      if (json.state) setState(json.state);
      return json as { state?: FiatState; error?: string; address?: string | null };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const bankStatus = state?.bank.status ?? "none";

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <header className="flex items-center justify-between border-b border-nexus-border bg-[#0a1220] px-4 py-3">
        <div>
          <div className="font-display text-sm font-semibold text-white">Fiat</div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
            Connected to Nexus Security Lab
          </div>
        </div>
        <div className="flex gap-3 text-xs">
          <Link href="/nexus-wallet" className="text-cyan-300">
            Apps
          </Link>
          <Link href="/" className="text-cyan-300">
            Nexus
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 p-4">
        {!sessionReady ? (
          <p className="text-sm text-slate-400">Checking wallet session…</p>
        ) : !user ? (
          <form onSubmit={submitAuth} className="panel space-y-3 p-4">
            <h1 className="font-display text-2xl text-white">Open fiat</h1>
            <p className="text-sm text-slate-400">Same Nexus account as the wallet apps.</p>
            <div className="flex gap-2 text-sm">
              <button type="button" onClick={() => setMode("register")} className={mode === "register" ? "text-white" : "text-slate-500"}>
                Register
              </button>
              <button type="button" onClick={() => setMode("login")} className={mode === "login" ? "text-white" : "text-slate-500"}>
                Login
              </button>
            </div>
            <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
            <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" type="password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required />
            {error ? <p className="text-sm text-amber-300">{error}</p> : null}
            <button disabled={busy} className="w-full rounded-lg bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">
              {busy ? "Working…" : mode === "register" ? "Create account" : "Sign in"}
            </button>
          </form>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{user.email}</span>
              <button
                onClick={async () => {
                  await fetch("/api/wallet/logout", { method: "POST" });
                  setUser(null);
                  setState(null);
                }}
              >
                Log out
              </button>
            </div>

            {error ? <p className="text-sm text-amber-300">{error}</p> : null}
            {note ? <p className="text-sm text-slate-300">{note}</p> : null}

            <section className="panel space-y-2 p-4">
              <div className="text-xs uppercase text-slate-500">Fiat balance</div>
              <div className="metric text-3xl text-white">${state?.availableUsd ?? "0.00"}</div>
              <p className="text-xs text-slate-400">Pending deposit: ${state?.pendingUsd ?? "0.00"}</p>
              <p className="text-xs text-slate-500">{state?.railNote}</p>
              <button type="button" className="rounded-lg border border-nexus-border px-3 py-1.5 text-xs text-cyan-300" onClick={() => refresh().catch(() => undefined)}>
                Refresh fiat
              </button>
            </section>

            {bankStatus === "none" || bankStatus === "failed" ? (
              <form
                className="panel space-y-3 p-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setBusy(true);
                  setError(null);
                  setNote(null);
                  try {
                    const start = await fetch("/api/wallet/fiat/instant", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ holderName, authorized: instantAuthorized }),
                    });
                    const started = await start.json();
                    if (!start.ok) throw new Error(started.error || "Instant bank connect failed");
                    const session = started.session as {
                      clientSecret: string;
                      publishableKey: string;
                      setupIntentId: string;
                    };
                    const Stripe = await loadStripeJs();
                    const stripe = Stripe(session.publishableKey);
                    const collected = await stripe.collectBankAccountForSetup({
                      clientSecret: session.clientSecret,
                      params: {
                        payment_method_type: "us_bank_account",
                        payment_method_data: {
                          billing_details: { name: holderName, email: user.email },
                        },
                      },
                    });
                    if (collected.error) throw new Error(collected.error.message || "Bank sign-in failed");
                    let status = collected.setupIntent?.status;
                    if (status === "requires_confirmation") {
                      const confirmed = await stripe.confirmUsBankAccountSetup(session.clientSecret);
                      if (confirmed.error) throw new Error(confirmed.error.message || "Bank authorization failed");
                      status = confirmed.setupIntent?.status;
                    }
                    if (status !== "succeeded" && status !== "requires_action") {
                      throw new Error("Bank account was not verified. The fiat balance is unchanged.");
                    }
                    const done = await fetch("/api/wallet/fiat/instant/complete", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({
                        setupIntentId: session.setupIntentId,
                        authorized: instantAuthorized,
                      }),
                    });
                    const finished = await done.json();
                    if (!done.ok) throw new Error(finished.error || "Instant bank connect failed");
                    setState(finished.state);
                    setNote(
                      finished.state?.bank?.status === "verified"
                        ? "Bank account verified."
                        : "This bank needs micro-deposit verification before it is connected.",
                    );
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Instant bank connect failed");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <h2 className="font-display text-lg text-white">Connect bank instantly</h2>
                <p className="text-xs text-slate-400">
                  Sign in to the bank with Stripe. A supported account can be verified during this step. If the bank cannot be verified instantly, Stripe falls back to micro-deposits.
                </p>
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Account holder name" value={holderName} onChange={(e) => setHolderName(e.target.value)} required />
                <label className="flex items-start gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={instantAuthorized} onChange={(e) => setInstantAuthorized(e.target.checked)} />
                  <span>I authorize Nexus to connect this bank account and to debit deposits I approve after it is verified.</span>
                </label>
                <button disabled={busy || !instantAuthorized} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                  Connect instantly
                </button>
              </form>
            ) : null}

            {bankStatus === "none" || bankStatus === "failed" ? (
              <form
                className="panel space-y-3 p-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const result = await post("/api/wallet/fiat/connect", {
                    holderName,
                    accountType,
                    routingNumber,
                    accountNumber,
                    authorized: connectAuthorized,
                  });
                  setAccountNumber("");
                  setRoutingNumber("");
                  if (result?.state) setNote("Bank details were submitted to the bank rail.");
                }}
              >
                <h2 className="font-display text-lg text-white">Connect bank manually</h2>
                <p className="text-xs text-slate-400">
                  Enter the routing and account number. Nexus sends micro-deposits only when the bank rail accepts the account. The full numbers are not shown again.
                </p>
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Account holder name" value={holderName} onChange={(e) => setHolderName(e.target.value)} required />
                <select className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                </select>
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Routing number" inputMode="numeric" value={routingNumber} onChange={(e) => setRoutingNumber(e.target.value)} required />
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Account number" inputMode="numeric" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} required />
                <label className="flex items-start gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={connectAuthorized} onChange={(e) => setConnectAuthorized(e.target.checked)} />
                  <span>I authorize Nexus to send micro-deposits to this account and, after I verify them, to debit deposits I approve.</span>
                </label>
                <button disabled={busy || !connectAuthorized} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                  Send micro-deposits
                </button>
              </form>
            ) : null}

            {bankStatus === "awaiting_microdeposits" ? (
              <form
                className="panel space-y-3 p-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const result = await post("/api/wallet/fiat/verify", {
                    amountOne,
                    amountTwo,
                    descriptorCode,
                    authorized: verifyAuthorized,
                  });
                  if (result?.state?.bank.status === "verified") {
                    setNote("Bank account verified.");
                  }
                }}
              >
                <h2 className="font-display text-lg text-white">Verify micro-deposits</h2>
                <p className="text-xs text-slate-400">
                  Account ending {state?.bank.accountLast4}.
                  {state?.bank.routingLast4 && /^\d{4}$/.test(state.bank.routingLast4)
                    ? ` Routing ending ${state.bank.routingLast4}.`
                    : ""}
                  {state?.bank.arrivalAt ? ` Expected arrival: ${state.bank.arrivalAt}.` : " Wait until the deposits appear in the bank account."}
                </p>
                {state?.bank.microdepositType === "descriptor_code" ? (
                  <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Code starting with SM" value={descriptorCode} onChange={(e) => setDescriptorCode(e.target.value)} required />
                ) : (
                  <>
                    <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="First amount, for example 0.32" value={amountOne} onChange={(e) => setAmountOne(e.target.value)} required />
                    <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Second amount, for example 0.45" value={amountTwo} onChange={(e) => setAmountTwo(e.target.value)} required />
                  </>
                )}
                <label className="flex items-start gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={verifyAuthorized} onChange={(e) => setVerifyAuthorized(e.target.checked)} />
                  <span>I authorize Nexus to verify this bank account with the amounts or code I entered.</span>
                </label>
                <button disabled={busy || !verifyAuthorized} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                  Verify and connect
                </button>
              </form>
            ) : null}

            {bankStatus === "verified" ? (
              <section className="panel space-y-2 p-4">
                <h2 className="font-display text-lg text-white">Bank connected</h2>
                <p className="text-sm text-slate-300">
                  {state?.bank.holderName} · {state?.bank.accountType} · account ending {state?.bank.accountLast4}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-lg border border-nexus-border px-3 py-2 text-sm"
                  onClick={() => post("/api/wallet/fiat/disconnect", {}).then(() => undefined)}
                >
                  Disconnect bank
                </button>
              </section>
            ) : null}

            {bankStatus !== "none" ? (
              <button
                type="button"
                disabled={busy}
                className="text-xs text-slate-400"
                onClick={() => post("/api/wallet/fiat/disconnect", {}).then(() => undefined)}
              >
                Disconnect bank
              </button>
            ) : null}

            <form
              className="panel space-y-3 p-4"
              onSubmit={async (event) => {
                event.preventDefault();
                const result = await post("/api/wallet/fiat/deposit", {
                  amount: depositAmount,
                  authorized: depositAuthorized,
                });
                if (result?.state) {
                  setNote("Deposit submitted. The fiat balance changes only after the bank rail reports it settled.");
                }
              }}
            >
              <h2 className="font-display text-lg text-white">Deposit to fiat</h2>
              <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="USD amount" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} required />
              <label className="flex items-start gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={depositAuthorized} onChange={(e) => setDepositAuthorized(e.target.checked)} />
                <span>I authorize this debit from the verified bank account.</span>
              </label>
              <button disabled={busy || !depositAuthorized || bankStatus !== "verified"} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                Deposit
              </button>
              {state?.deposits.length ? (
                <ul className="space-y-1 text-xs text-slate-400">
                  {state.deposits.map((deposit) => (
                    <li key={deposit.id}>
                      ${deposit.amountUsd} · {deposit.status}
                    </li>
                  ))}
                </ul>
              ) : null}
            </form>

            <form
              className="panel space-y-3 p-4"
              onSubmit={async (event) => {
                event.preventDefault();
                const result = await post("/api/wallet/fiat/buy", {
                  chain: buyChain,
                  amount: buyAmount,
                  authorized: buyAuthorized,
                });
                if (result?.error) setNote(result.error);
              }}
            >
              <h2 className="font-display text-lg text-white">Buy crypto from fiat</h2>
              <select className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" value={buyChain} onChange={(e) => setBuyChain(e.target.value as typeof buyChain)}>
                {CHAINS.map((chain) => (
                  <option key={chain.id} value={chain.id}>
                    {chain.label}
                  </option>
                ))}
              </select>
              <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="USD amount" value={buyAmount} onChange={(e) => setBuyAmount(e.target.value)} required />
              <label className="flex items-start gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={buyAuthorized} onChange={(e) => setBuyAuthorized(e.target.checked)} />
                <span>I authorize a review of this purchase from the fiat balance.</span>
              </label>
              <button disabled={busy || !buyAuthorized} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                Buy from fiat
              </button>
              <p className="text-xs text-slate-500">{state?.buyNote}</p>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
