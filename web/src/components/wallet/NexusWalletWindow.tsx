"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatUsd } from "@/lib/format";

type Chain = "bitcoin" | "ethereum" | "solana" | "cosmos";
type Tab = "balance" | "send" | "receive" | "buy" | "sell" | "swap";

type User = { id: string; email: string; wallet_status: string; wallet_error: string | null };

type Portfolio = {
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
  hubTokens?: {
    available: boolean;
    error?: string;
    tokens: Array<{
      denom: string;
      atomic: string;
      display: string | null;
      baseDenom: string | null;
      path: string | null;
      ibc: boolean;
    }>;
  };
};

type Intent = {
  id: string;
  network: string;
  asset: string;
  to_address: string;
  amount_display: string;
  fee_display: string | null;
  fee_asset: string | null;
  approval_nonce: string;
};

type Quote = {
  available: boolean;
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
};

const TABS: Tab[] = ["balance", "send", "receive", "buy", "sell", "swap"];

export function NexusWalletWindow({
  chain,
  appName,
}: {
  chain: Chain;
  appName: string;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">("register");
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [tab, setTab] = useState<Tab>("balance");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toAddress, setToAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [denom, setDenom] = useState("uatom");
  const [channel, setChannel] = useState("");
  const [channels, setChannels] = useState<Array<{ channelId: string; chainId: string | null }>>([]);
  const [pending, setPending] = useState<Intent | null>(null);
  const [qr, setQr] = useState<{ address: string; network: string; qrDataUrl: string } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [checkoutNote, setCheckoutNote] = useState<string | null>(null);
  const [checkoutReady, setCheckoutReady] = useState(false);
  const [checkoutBlock, setCheckoutBlock] = useState<string | null>(null);
  const [swapPending, setSwapPending] = useState<{
    id: string;
    approval_nonce: string;
    amount_display: string;
    expected_out_display: string;
    input_asset: string;
    output_asset: string;
    venue: string;
  } | null>(null);
  const [installEvent, setInstallEvent] = useState<Event | null>(null);

  const refresh = useCallback(async () => {
    try {
      const me = await fetch("/api/wallet/me", { cache: "no-store" });
      if (!me.ok) {
        setUser(null);
        setPortfolio(null);
        return;
      }
      const meJson = await me.json();
      setUser(meJson.user);
      const portfolioRes = await fetch("/api/wallet/portfolio", { cache: "no-store" });
      if (portfolioRes.ok) {
        const json = await portfolioRes.json();
        setPortfolio(json.portfolio);
      }
      if (chain === "cosmos") {
        const channelRes = await fetch("/api/wallet/ibc/channels", { cache: "no-store" });
        if (channelRes.ok) {
          const json = await channelRes.json();
          setChannels(json.channels ?? []);
        }
      }
    } finally {
      setSessionReady(true);
    }
  }, [chain]);

  useEffect(() => {
    refresh().catch(() => undefined);
    const id = window.setInterval(() => {
      refresh().catch(() => undefined);
    }, 20000);
    return () => window.clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (tab !== "buy" || !user) {
      setCheckoutReady(false);
      setCheckoutBlock(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/wallet/trade/onramp?chain=${chain}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setCheckoutReady(false);
          setCheckoutBlock(json.error || "Fiat checkout unavailable");
          return;
        }
        const status = json.status as { ready?: boolean; error?: string; note?: string };
        setCheckoutReady(Boolean(status.ready));
        setCheckoutBlock(status.ready ? null : status.error || status.note || "Fiat checkout unavailable");
      })
      .catch(() => {
        if (!cancelled) {
          setCheckoutReady(false);
          setCheckoutBlock("Fiat checkout unavailable");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, chain, user]);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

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
      if (!res.ok) throw new Error(json.error || "Auth failed");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auth failed");
    } finally {
      setBusy(false);
    }
  }

  async function prepareSend(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/intents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chain,
          toAddress,
          amount,
          clientRequestId: crypto.randomUUID(),
          denom: chain === "cosmos" ? denom : undefined,
          sourceChannel: chain === "cosmos" && channel ? channel : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to prepare transfer");
      setPending(json.intent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setBusy(false);
    }
  }

  async function approveSend() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/intents/${pending.id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalNonce: pending.approval_nonce }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Approval failed");
      setPending(null);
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
    setQr(null);
    setError(null);
    const res = await fetch(`/api/wallet/qr?chain=${chain}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Deposit address unavailable");
      return;
    }
    setQr({ address: json.address, network: json.network, qrDataUrl: json.qrDataUrl });
  }

  async function startFiatCheckout() {
    setBusy(true);
    setError(null);
    setCheckoutNote(null);
    try {
      const res = await fetch("/api/wallet/trade/onramp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chain, amount }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Fiat checkout unavailable");
      const checkout = json.checkout as {
        available: boolean;
        checkoutUrl: string | null;
        note: string;
        error?: string;
      };
      if (!checkout.available || !checkout.checkoutUrl) {
        throw new Error(checkout.error || checkout.note || "Fiat checkout unavailable");
      }
      setCheckoutNote(checkout.note);
      window.open(checkout.checkoutUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Fiat checkout failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadQuote(kind: "fiat" | "swap", side: "buy" | "sell") {
    setBusy(true);
    setError(null);
    setQuote(null);
    setCheckoutNote(null);
    try {
      const res = await fetch("/api/wallet/trade/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind,
          side,
          chain,
          amount,
          direction: side === "sell" ? "sell-native" : "buy-native",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Quote unavailable");
      setQuote(json.quote);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quote failed");
    } finally {
      setBusy(false);
    }
  }

  async function prepareSwap() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/trade/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chain,
          amount,
          direction: "sell-native",
          clientRequestId: crypto.randomUUID(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to prepare swap");
      setSwapPending(json.intent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Swap failed");
    } finally {
      setBusy(false);
    }
  }

  async function approveSwap() {
    if (!swapPending) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/trade/swap/${swapPending.id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approvalNonce: swapPending.approval_nonce }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Swap approval failed");
      setSwapPending(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Swap approval failed");
    } finally {
      setBusy(false);
    }
  }

  const selected = portfolio?.balances.find((row) => row.chain === chain);
  const ready = portfolio?.walletStatus === "provisioned" && Boolean(selected?.address);

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <header className="flex items-center justify-between border-b border-nexus-border bg-[#0a1220] px-4 py-3">
        <div>
          <div className="font-display text-sm font-semibold text-white">{appName}</div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
            Connected to Nexus Security Lab
          </div>
        </div>
        <div className="flex items-center gap-2">
          {installEvent ? (
            <button
              className="rounded-lg border border-nexus-border px-2 py-1 text-xs"
              onClick={() => {
                const prompt = installEvent as Event & { prompt?: () => Promise<void> };
                prompt.prompt?.();
              }}
            >
              Install
            </button>
          ) : null}
          <Link href="/nexus-wallet" className="text-xs text-cyan-300">
            Apps
          </Link>
          <Link href="/" className="text-xs text-cyan-300">
            Nexus
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 p-4">
        {!sessionReady ? (
          <p className="text-sm text-slate-400">Checking wallet session…</p>
        ) : !user ? (
          <form onSubmit={submitAuth} className="panel space-y-3 p-4">
            <h1 className="font-display text-2xl text-white">Open wallet</h1>
            <p className="text-sm text-slate-400">
              Same Nexus account as the dashboard. Keys stay on the server. No seed phrase is shown.
            </p>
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
              {busy ? "Working…" : mode === "register" ? "Create wallet" : "Sign in"}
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
                  setPortfolio(null);
                }}
              >
                Log out
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {TABS.map((item) => (
                <button
                  key={item}
                  onClick={() => {
                    setTab(item);
                    setQuote(null);
                    setCheckoutNote(null);
                    setPending(null);
                    setSwapPending(null);
                    setAmount("");
                    setError(null);
                  }}
                  className={`rounded-full px-3 py-1 text-xs capitalize ${tab === item ? "bg-blue-600 text-white" : "bg-black/30 text-slate-400"}`}
                >
                  {item}
                </button>
              ))}
            </div>

            {error ? <p className="text-sm text-amber-300">{error}</p> : null}
            {user.wallet_error ? <p className="text-sm text-amber-300">{user.wallet_error}</p> : null}
            {portfolio?.walletError && portfolio.walletError !== user.wallet_error ? (
              <p className="text-sm text-amber-300">{portfolio.walletError}</p>
            ) : null}

            {tab === "balance" ? (
              <section className="panel space-y-3 p-4">
                <div className="text-xs uppercase text-slate-500">{selected?.network}</div>
                <div className="metric text-3xl text-white">
                  {selected?.available ? selected.display : "Unavailable"} {selected?.asset}
                </div>
                <div className="text-sm text-slate-400">{formatUsd(selected?.usd ?? null)}</div>
                <div className="break-all font-mono text-[11px] text-slate-500">
                  {selected?.address || "No address provisioned"}
                </div>
                {selected?.error ? <p className="text-xs text-amber-300">{selected.error}</p> : null}
                {chain === "bitcoin" && selected?.available ? (
                  <div className="space-y-1 text-xs text-slate-400">
                    <p>Confirmed ({selected.minConfirmations ?? 6}+ confirmations): {selected.confirmedDisplay ?? selected.display} BTC</p>
                    <p>In chain, below {selected.minConfirmations ?? 6} confirmations: {selected.pendingDisplay ?? "0"} BTC</p>
                    <p>Mempool, unconfirmed: {selected.unconfirmedDisplay ?? "0"} BTC</p>
                    <p>Tip height: {selected.tipHeight ?? "Unavailable"}</p>
                    <p>Proof-of-Work tip inclusion is probabilistic. Mempool outputs are not confirmed.</p>
                    <button
                      type="button"
                      className="rounded-lg border border-nexus-border px-3 py-1.5 text-xs text-cyan-300"
                      onClick={() => {
                        refresh().catch(() => undefined);
                      }}
                    >
                      Update balance
                    </button>
                  </div>
                ) : null}
                {chain === "cosmos" ? (
                  <div className="space-y-2">
                    <h2 className="text-sm text-white">IBC tokens</h2>
                    {!portfolio?.hubTokens?.available ? (
                      <p className="text-xs text-amber-300">{portfolio?.hubTokens?.error || "IBC balances unavailable"}</p>
                    ) : portfolio.hubTokens.tokens.length === 0 ? (
                      <p className="text-xs text-slate-500">No Hub token balances returned.</p>
                    ) : (
                      portfolio.hubTokens.tokens.map((token) => (
                        <div key={token.denom} className="rounded-lg border border-nexus-border p-2 text-xs">
                          <div className="text-white">{token.display ?? token.atomic}</div>
                          <div className="break-all text-slate-500">{token.baseDenom || token.denom}</div>
                          {token.path ? <div className="text-slate-500">{token.path}</div> : null}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
                <p className="text-xs text-slate-500">{portfolio?.disclaimer}</p>
              </section>
            ) : null}

            {tab === "send" ? (
              <form onSubmit={prepareSend} className="panel space-y-3 p-4">
                {chain === "cosmos" ? (
                  <>
                    <select className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" value={denom} onChange={(e) => setDenom(e.target.value)}>
                      <option value="uatom">ATOM</option>
                      {(portfolio?.hubTokens?.tokens ?? [])
                        .filter((token) => token.denom !== "uatom")
                        .map((token) => (
                          <option key={token.denom} value={token.denom}>
                            {token.baseDenom || token.denom}
                          </option>
                        ))}
                    </select>
                    <select className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" value={channel} onChange={(e) => setChannel(e.target.value)}>
                      <option value="">Bank send on Cosmos Hub</option>
                      {channels.map((item) => (
                        <option key={item.channelId} value={item.channelId}>
                          IBC {item.channelId} {item.chainId ? `→ ${item.chainId}` : ""}
                        </option>
                      ))}
                    </select>
                  </>
                ) : null}
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Recipient" value={toAddress} onChange={(e) => setToAddress(e.target.value)} required />
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder={chain === "cosmos" && denom !== "uatom" ? "Atomic amount" : "Amount"} value={amount} onChange={(e) => setAmount(e.target.value)} required />
                <button disabled={busy || !ready} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                  Review transfer
                </button>
                {pending ? (
                  <div className="rounded-lg border border-blue-500/30 p-3 text-sm">
                    <p>{pending.amount_display} {pending.asset}</p>
                    <p className="break-all text-xs text-slate-400">{pending.to_address}</p>
                    <p className="text-xs">Fee: {pending.fee_display} {pending.fee_asset}</p>
                    <button type="button" onClick={approveSend} disabled={busy} className="mt-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white">
                      Explicitly approve and sign
                    </button>
                  </div>
                ) : null}
              </form>
            ) : null}

            {tab === "receive" ? (
              <section className="panel space-y-3 p-4">
                <button onClick={loadReceive} disabled={!ready} className="rounded-lg border border-nexus-border px-3 py-2 text-sm disabled:opacity-50">
                  Show deposit address
                </button>
                {qr ? (
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qr.qrDataUrl} alt="Deposit QR" className="rounded-lg bg-white p-2" />
                    <p className="text-xs text-slate-500">{qr.network}</p>
                    <p className="break-all font-mono text-sm">{qr.address}</p>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Deposit address appears only after provisioning.</p>
                )}
              </section>
            ) : null}

            {tab === "buy" || tab === "sell" ? (
              <section className="panel space-y-3 p-4">
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder={tab === "buy" ? "USD amount" : "Token amount"} value={amount} onChange={(e) => setAmount(e.target.value)} />
                <button disabled={busy} onClick={() => loadQuote("fiat", tab)} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white">
                  Get live quote
                </button>
                {tab === "buy" ? (
                  <p className="text-xs text-slate-400">
                    Bank deposits use{" "}
                    <Link href="/nexus-wallet/fiat" className="text-cyan-300">
                      Nexus Fiat
                    </Link>
                    . Buying from that fiat balance stays closed until a venue can deliver the coins.
                  </p>
                ) : null}
                {tab === "buy" && selected?.address ? (
                  <p className="break-all font-mono text-xs text-slate-400">
                    Wallet address for checkout: {selected.address}
                  </p>
                ) : null}
                {tab === "buy" && checkoutBlock ? (
                  <p className="text-sm text-amber-200">{checkoutBlock}</p>
                ) : null}
                {quote ? (
                  <div className="text-sm text-slate-300">
                    <p>{quote.available ? `${quote.amountOut} ${quote.outputAsset}` : "Unavailable"}</p>
                    <p className="text-xs text-slate-500">{quote.note}</p>
                    {quote.error ? <p className="text-xs text-amber-300">{quote.error}</p> : null}
                    {checkoutNote ? <p className="text-xs text-slate-400">{checkoutNote}</p> : null}
                    {tab === "buy" ? (
                      <button
                        disabled={busy || !amount || !checkoutReady}
                        onClick={startFiatCheckout}
                        className="mt-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white disabled:opacity-50"
                      >
                        Buy with fiat
                      </button>
                    ) : (
                      <button disabled className="mt-2 rounded-lg border border-nexus-border px-3 py-2 text-sm opacity-50">
                        Fiat sell unavailable
                      </button>
                    )}
                  </div>
                ) : null}
              </section>
            ) : null}

            {tab === "swap" ? (
              <section className="panel space-y-3 p-4">
                <input className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm" placeholder="Amount to swap" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <button disabled={busy} onClick={() => loadQuote("swap", "sell")} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white">
                  Get live swap quote
                </button>
                {quote ? (
                  <div className="space-y-2 text-sm text-slate-300">
                    <p>{quote.available ? `${quote.amountIn} ${quote.inputAsset} → ${quote.amountOut} ${quote.outputAsset}` : "Unavailable"}</p>
                    <p className="text-xs text-slate-500">{quote.note}</p>
                    {quote.error ? <p className="text-xs text-amber-300">{quote.error}</p> : null}
                    <button disabled={busy || !ready || !quote.executable} onClick={prepareSwap} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white disabled:opacity-50">
                      Prepare swap
                    </button>
                  </div>
                ) : null}
                {swapPending ? (
                  <div className="rounded-lg border border-blue-500/30 p-3 text-sm">
                    <p>
                      {swapPending.amount_display} {swapPending.input_asset} → {swapPending.expected_out_display} {swapPending.output_asset}
                    </p>
                    <p className="text-xs text-slate-500">Quoted by {swapPending.venue}. This is not a fill.</p>
                    <button onClick={approveSwap} disabled={busy} className="mt-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm text-white">
                      Explicitly approve and sign
                    </button>
                  </div>
                ) : null}
              </section>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
