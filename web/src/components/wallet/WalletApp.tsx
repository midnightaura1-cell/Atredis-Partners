"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatUsd } from "@/lib/format";

type User = {
  id: string;
  email: string;
  wallet_status: string;
  wallet_error: string | null;
};

type Portfolio = {
  networkMode: string;
  mainnetTransfersEnabled: boolean;
  providerConfigured: boolean;
  walletStatus: string;
  walletError: string | null;
  totalUsd: number | null;
  disclaimer: string;
  balances: Array<{
    chain: string;
    network: string;
    asset: string;
    address: string | null;
    available: boolean;
    display: string | null;
    usd: number | null;
    error?: string;
    confirmedDisplay?: string | null;
    pendingDisplay?: string | null;
    unconfirmedDisplay?: string | null;
    minConfirmations?: number | null;
    tipHeight?: number | null;
  }>;
};

type Intent = {
  id: string;
  chain: string;
  network: string;
  asset: string;
  from_address: string;
  to_address: string;
  amount_display: string;
  fee_display: string | null;
  fee_asset: string | null;
  status: string;
  approval_nonce: string;
  tx_hash: string | null;
  confirmations: number | null;
  error: string | null;
  created_at: string;
};

export function WalletApp() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">("register");
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [intents, setIntents] = useState<Intent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendChain, setSendChain] = useState("ethereum");
  const [toAddress, setToAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [pendingIntent, setPendingIntent] = useState<Intent | null>(null);
  const [receiveChain, setReceiveChain] = useState("ethereum");
  const [qr, setQr] = useState<{
    address: string;
    network: string;
    qrDataUrl: string;
  } | null>(null);
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const walletReady =
    Boolean(portfolio?.providerConfigured) &&
    portfolio?.walletStatus === "provisioned";

  const refresh = useCallback(async () => {
    try {
      const me = await fetch("/api/wallet/me", { cache: "no-store" });
      if (!me.ok) {
        setUser(null);
        setPortfolio(null);
        setIntents([]);
        return;
      }
      const meJson = await me.json();
      setUser(meJson.user);
      const [p, h] = await Promise.all([
        fetch("/api/wallet/portfolio", { cache: "no-store" }),
        fetch("/api/wallet/intents", { cache: "no-store" }),
      ]);
      if (p.ok) {
        const pj = await p.json();
        setPortfolio(pj.portfolio);
      }
      if (h.ok) {
        const hj = await h.json();
        setIntents(hj.intents ?? []);
      }
    } finally {
      setSessionReady(true);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => undefined);
    const id = window.setInterval(() => {
      refresh().catch(() => undefined);
    }, 20000);
    return () => window.clearInterval(id);
  }, [refresh]);

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        mode === "register" ? "/api/wallet/register" : "/api/wallet/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Auth failed");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auth failed");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/wallet/logout", { method: "POST" });
    setUser(null);
    setPortfolio(null);
    setIntents([]);
  }

  async function prepareSend(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/intents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chain: sendChain,
          toAddress,
          amount,
          clientRequestId: crypto.randomUUID(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to prepare transfer");
      setPendingIntent(json.intent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!pendingIntent) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/wallet/intents/${pendingIntent.id}/approve`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            approvalNonce: pendingIntent.approval_nonce,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Approval failed");
      setPendingIntent(null);
      setToAddress("");
      setAmount("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadReceive() {
    setReceiveError(null);
    setQr(null);
    const res = await fetch(`/api/wallet/qr?chain=${receiveChain}`, {
      cache: "no-store",
    });
    const json = await res.json();
    if (!res.ok) {
      setReceiveError(json.error || "Deposit address unavailable");
      return;
    }
    setQr({
      address: json.address,
      network: json.network,
      qrDataUrl: json.qrDataUrl,
    });
  }

  if (!sessionReady) {
    return <p className="text-sm text-slate-400">Checking wallet session…</p>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Embedded Wallet
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Register or sign in. Nexus creates the wallet on the server after
            account creation. No seed phrase is shown.
          </p>
        </div>
        <form onSubmit={submitAuth} className="panel space-y-4 p-5">
          <div className="flex gap-2 text-sm">
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`rounded px-3 py-1 ${mode === "register" ? "bg-blue-600 text-white" : "text-slate-400"}`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`rounded px-3 py-1 ${mode === "login" ? "bg-blue-600 text-white" : "text-slate-400"}`}
            >
              Login
            </button>
          </div>
          <label className="block text-sm">
            <span className="text-slate-400">Email</span>
            <input
              className="mt-1 w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-400">Password (min 10)</span>
            <input
              className="mt-1 w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              minLength={10}
              required
            />
          </label>
          {error ? <p className="text-sm text-amber-300">{error}</p> : null}
          <button
            disabled={busy}
            className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? "Working…" : mode === "register" ? "Create account" : "Sign in"}
          </button>
        </form>
        <Link href="/" className="text-sm text-blue-300">
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Embedded Wallet
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Signed in as {user.email} · Mainnet · Transfers require explicit approval
          </p>
        </div>
        <button
          onClick={logout}
          className="rounded-lg border border-nexus-border px-3 py-1.5 text-sm text-slate-300"
        >
          Log out
        </button>
      </div>

      {portfolio ? (
        <div className="panel space-y-2 p-4 text-sm text-slate-300">
          <p>{portfolio.disclaimer}</p>
          <p>
            Provider:{" "}
            Nexus server signer
          </p>
          <p>Wallet status: {portfolio.walletStatus}</p>
          {portfolio.walletError ? (
            <p className="text-amber-300">{portfolio.walletError}</p>
          ) : null}
          <p className="metric text-2xl text-white">
            Portfolio:{" "}
            {portfolio.totalUsd == null ? "Unavailable" : formatUsd(portfolio.totalUsd)}
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {(portfolio?.balances ?? []).map((b) => (
          <div key={b.chain} className="panel p-4">
            <div className="text-xs uppercase text-slate-500">{b.network}</div>
            <div className="mt-1 font-medium text-white">
              {b.asset} · {b.chain}
            </div>
            <div className="metric mt-3 text-xl text-white">
              {b.available ? b.display : "Unavailable"}
            </div>
            <div className="text-sm text-slate-400">{formatUsd(b.usd)}</div>
            <div className="mt-2 break-all font-mono text-[11px] text-slate-500">
              {b.address || "No address provisioned"}
            </div>
            {b.chain === "bitcoin" && b.available ? (
              <div className="mt-2 space-y-1 text-[11px] text-slate-400">
                <p>Confirmed ({b.minConfirmations ?? 6}+): {b.confirmedDisplay ?? b.display} BTC</p>
                <p>Below {b.minConfirmations ?? 6} confirmations: {b.pendingDisplay ?? "0"} BTC</p>
                <p>Mempool unconfirmed: {b.unconfirmedDisplay ?? "0"} BTC</p>
                <p>Tip height: {b.tipHeight ?? "Unavailable"}</p>
              </div>
            ) : null}
            {b.error ? (
              <p className="mt-2 text-[11px] text-amber-300">{b.error}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-4 p-5">
          <h3 className="font-display text-lg text-white">Send</h3>
          {!walletReady ? (
            <p className="text-sm text-amber-300">
              Transfers stay disabled until the wallet is provisioned.
            </p>
          ) : null}
          <form onSubmit={prepareSend} className="space-y-3">
            <select
              className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm"
              value={sendChain}
              onChange={(e) => setSendChain(e.target.value)}
            >
              <option value="bitcoin">Bitcoin</option>
              <option value="ethereum">Ethereum</option>
              <option value="solana">Solana</option>
              <option value="cosmos">Cosmos Hub / IBC</option>
            </select>
            <input
              className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm"
              placeholder="Recipient address"
              value={toAddress}
              onChange={(e) => setToAddress(e.target.value)}
              required
            />
            <input
              className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm"
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <button
              disabled={busy || !walletReady}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Review transfer
            </button>
          </form>

          {pendingIntent ? (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-sm">
              <h4 className="font-medium text-white">Approve transaction</h4>
              <ul className="mt-2 space-y-1 text-slate-300">
                <li>Network: {pendingIntent.network}</li>
                <li>
                  Amount: {pendingIntent.amount_display} {pendingIntent.asset}
                </li>
                <li>
                  Fee: {pendingIntent.fee_display} {pendingIntent.fee_asset}
                </li>
                <li className="break-all">To: {pendingIntent.to_address}</li>
              </ul>
              <button
                onClick={approve}
                disabled={busy}
                className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                Explicitly approve &amp; sign
              </button>
            </div>
          ) : null}
        </section>

        <section className="panel space-y-4 p-5">
          <h3 className="font-display text-lg text-white">Receive</h3>
          <div className="flex gap-2">
            <select
              className="flex-1 rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm"
              value={receiveChain}
              onChange={(e) => setReceiveChain(e.target.value)}
            >
              <option value="bitcoin">Bitcoin</option>
              <option value="ethereum">Ethereum</option>
              <option value="solana">Solana</option>
              <option value="cosmos">Cosmos Hub</option>
            </select>
            <button
              type="button"
              onClick={loadReceive}
              disabled={!walletReady}
              className="rounded-lg border border-nexus-border px-3 py-2 text-sm disabled:opacity-50"
            >
              Show QR
            </button>
          </div>
          {receiveError ? (
            <p className="text-sm text-amber-300">{receiveError}</p>
          ) : null}
          {qr ? (
            <div className="space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qr.qrDataUrl}
                alt="Deposit QR"
                className="rounded-lg bg-white p-2"
              />
              <p className="text-xs text-slate-500">{qr.network}</p>
              <p className="break-all font-mono text-sm text-slate-200">
                {qr.address}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Deposit addresses appear only after wallet provisioning.
            </p>
          )}
        </section>
      </div>

      <section className="panel p-5">
        <h3 className="font-display text-lg text-white">Transaction history</h3>
        <div className="mt-3 space-y-2">
          {intents.length === 0 ? (
            <p className="text-sm text-slate-500">No transactions yet.</p>
          ) : (
            intents.map((tx) => (
              <div
                key={tx.id}
                className="rounded-lg border border-nexus-border bg-black/20 p-3 text-sm"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-white">
                    {tx.amount_display} {tx.asset} · {tx.network}
                  </span>
                  <span className="uppercase text-xs text-slate-400">
                    {tx.status}
                  </span>
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-slate-500">
                  {tx.tx_hash || "Awaiting broadcast"} · confirmations:{" "}
                  {tx.confirmations ?? "—"}
                </div>
                {tx.error ? (
                  <p className="mt-1 text-xs text-amber-300">{tx.error}</p>
                ) : null}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
