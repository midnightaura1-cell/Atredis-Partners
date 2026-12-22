"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AuthState,
  ClientState,
  WalletSource,
  useTurnkey,
  type WalletAccount,
} from "@turnkey/react-wallet-kit";
import { formatUsd } from "@/lib/format";
import type { WalletChain } from "@/lib/wallet/config";
import {
  KIT_CREATE_ACCOUNTS,
  KIT_WALLET_NAME,
  chainFromAddressFormat,
  isMainnetBitcoinFormat,
  missingKitAccounts,
} from "@/lib/wallet/kit-accounts";

type Portfolio = {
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
  }>;
};

type Prepared = {
  chain: WalletChain;
  network: string;
  asset: string;
  from: string;
  to: string;
  amountDisplay: string;
  feeDisplay: string;
  feeAsset: string;
  unsignedPayload: string;
  transactionType:
    | "TRANSACTION_TYPE_BITCOIN"
    | "TRANSACTION_TYPE_ETHEREUM"
    | "TRANSACTION_TYPE_SOLANA";
  rpcUrl: string;
};

type HistoryRow = {
  chain: string;
  network: string;
  amountDisplay: string;
  asset: string;
  txHash: string;
  confirmations: number | null;
  status: string;
};

function accountChain(account: WalletAccount): WalletChain | null {
  if (isMainnetBitcoinFormat(account.addressFormat)) return null;
  return chainFromAddressFormat(account.addressFormat);
}

export function TurnkeyKitWallet() {
  const {
    clientState,
    authState,
    user,
    wallets,
    handleLogin,
    logout,
    createWallet,
    refreshWallets,
    createWalletAccounts,
    handleConnectExternalWallet,
    fetchWalletProviders,
    connectWalletAccount,
    disconnectWalletAccount,
    signTransaction,
    signAndSendTransaction,
    handleSignMessage,
  } = useTurnkey();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [providers, setProviders] = useState<
    Array<{
      name: string;
      namespace: string;
      connected: string[];
      provider: Awaited<ReturnType<typeof fetchWalletProviders>>[number];
    }>
  >([]);
  const [sendChain, setSendChain] = useState<WalletChain>("ethereum");
  const [toAddress, setToAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState<Prepared | null>(null);
  const [receiveChain, setReceiveChain] = useState<WalletChain>("ethereum");
  const [qr, setQr] = useState<{
    address: string;
    network: string;
    qrDataUrl: string;
  } | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [messageSig, setMessageSig] = useState<string | null>(null);

  const embeddedWallets = wallets.filter(
    (wallet) => wallet.source === WalletSource.Embedded,
  );
  const connectedWallets = wallets.filter(
    (wallet) => wallet.source === WalletSource.Connected,
  );

  const kitAccounts = useMemo(() => {
    return wallets.flatMap((wallet) =>
      wallet.accounts
        .map((account) => {
          const chain = accountChain(account);
          if (!chain || !account.address) return null;
          return {
            chain,
            address: account.address,
            account,
            source: wallet.source,
            walletName: wallet.walletName,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row != null),
    );
  }, [wallets]);

  const embeddedAccounts = kitAccounts.filter(
    (row) => row.source === WalletSource.Embedded,
  );
  const hasEmbeddedWallet = embeddedWallets.length > 0;

  const refreshPortfolio = useCallback(async () => {
    const res = await fetch("/api/wallet/kit/balances", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        accounts: embeddedAccounts.map((row) => ({
          chain: row.chain,
          address: row.address,
        })),
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Balances unavailable");
    setPortfolio(json.portfolio);
  }, [embeddedAccounts]);

  useEffect(() => {
    if (authState !== AuthState.Authenticated) {
      setPortfolio(null);
      return;
    }
    refreshPortfolio().catch((err) => {
      setError(err instanceof Error ? err.message : "Balances unavailable");
    });
  }, [authState, refreshPortfolio]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function createEmbeddedWallet() {
    await run(async () => {
      await createWallet({
        walletName: KIT_WALLET_NAME,
        accounts: KIT_CREATE_ACCOUNTS,
      });
      await refreshWallets();
    });
  }

  async function addMissingAccounts() {
    const wallet = embeddedWallets[0];
    if (!wallet) return;
    const missing = missingKitAccounts(
      wallet.accounts.map((account) => account.addressFormat),
    );
    if (missing.length === 0) return;
    await run(async () => {
      await createWalletAccounts({
        walletId: wallet.walletId,
        accounts: missing,
      });
      await refreshWallets();
    });
  }

  async function loadProviders() {
    await run(async () => {
      const list = await fetchWalletProviders();
      setProviders(
        list.map((provider) => ({
          name: provider.info.name,
          namespace: provider.chainInfo.namespace,
          connected: provider.connectedAddresses,
          provider,
        })),
      );
    });
  }

  async function prepareSend(e: React.FormEvent) {
    e.preventDefault();
    const from = kitAccounts.find((row) => row.chain === sendChain);
    if (!from) {
      setError("No Turnkey account is available for this chain");
      return;
    }
    await run(async () => {
      const res = await fetch("/api/wallet/kit/prepare", {
        method: "POST",
        headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chain: sendChain,
            from: from.address,
            to: toAddress,
            amount,
          }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to prepare transfer");
      setPending(json.prepared);
    });
  }

  async function approveSend() {
    if (!pending) return;
    const match = kitAccounts.find(
      (row) => row.chain === pending.chain && row.address === pending.from,
    );
    if (!match) {
      setError("Signing account is no longer available");
      return;
    }
    await run(async () => {
      const connectedEth =
        match.account.source === WalletSource.Connected &&
        pending.chain === "ethereum";
      let txHash: string;
      if (connectedEth) {
        txHash = await signAndSendTransaction({
          walletAccount: match.account,
          unsignedTransaction: pending.unsignedPayload,
          transactionType: pending.transactionType,
          rpcUrl: pending.rpcUrl,
        });
      } else {
        const signed = await signTransaction({
          walletAccount: match.account,
          unsignedTransaction: pending.unsignedPayload,
          transactionType: pending.transactionType,
        });
        const res = await fetch("/api/wallet/kit/broadcast", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chain: pending.chain,
            signedTransaction: signed,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Broadcast failed");
        txHash = json.txHash;
      }
      if (!txHash) throw new Error("Chain did not return a transaction hash");
      setHistory((rows) => [
        {
          chain: pending.chain,
          network: pending.network,
          amountDisplay: pending.amountDisplay,
          asset: pending.asset,
          txHash,
          confirmations: null,
          status: "broadcast",
        },
        ...rows,
      ]);
      setPending(null);
      setToAddress("");
      setAmount("");
      await refreshPortfolio().catch(() => undefined);
      const statusRes = await fetch(
        `/api/wallet/kit/status?chain=${pending.chain}&txHash=${encodeURIComponent(txHash)}`,
        { cache: "no-store" },
      );
      if (statusRes.ok) {
        const statusJson = await statusRes.json();
        setHistory((rows) =>
          rows.map((row) =>
            row.txHash === txHash
              ? {
                  ...row,
                  confirmations: statusJson.status?.confirmations ?? null,
                  status: statusJson.status?.confirmed
                    ? "confirmed"
                    : statusJson.status?.failed
                      ? "failed"
                      : "broadcast",
                }
              : row,
          ),
        );
      }
    });
  }

  async function loadReceive() {
    const account = embeddedAccounts.find((row) => row.chain === receiveChain);
    if (!account) {
      setQr(null);
      setError("No Turnkey deposit address is available for this chain");
      return;
    }
    await run(async () => {
      const res = await fetch(
        `/api/wallet/kit/qr?chain=${receiveChain}&address=${encodeURIComponent(account.address)}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "QR unavailable");
      setQr({
        address: json.address,
        network: json.network,
        qrDataUrl: json.qrDataUrl,
      });
    });
  }

  async function signTestMessage() {
    const account = kitAccounts.find((row) => row.chain === "ethereum")?.account;
    if (!account) {
      setError("No Ethereum account is available to sign a message");
      return;
    }
    await run(async () => {
      const result = await handleSignMessage({
        walletAccount: account,
        message: "Nexus Security Lab testnet message",
        addEthereumPrefix: account.source === WalletSource.Connected,
      });
      setMessageSig(result.r && result.s ? `${result.r}${result.s}` : "signed");
    });
  }

  if (clientState === undefined || clientState === ClientState.Loading) {
    return (
      <p className="text-sm text-slate-400">Initializing Turnkey wallet kit…</p>
    );
  }

  if (clientState === ClientState.Error) {
    return (
      <div className="panel space-y-3 p-5 text-sm text-amber-200">
        <p>Turnkey Embedded Wallet Kit failed to initialize.</p>
        <p>
          Confirm the organization ID and Auth Proxy config ID, and that Auth
          Proxy is enabled in the Turnkey Dashboard under Embedded Wallets →
          Configuration.
        </p>
        <Link href="/" className="text-blue-300">
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  if (authState !== AuthState.Authenticated) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Embedded Wallet
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with Turnkey Auth Proxy. Wallets are created in your Turnkey
            sub-organization. Nexus never stores seed phrases, private keys, or
            signing shares.
          </p>
        </div>
        <button
          onClick={() => handleLogin()}
          className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
        >
          Log in or sign up
        </button>
        {error ? <p className="text-sm text-amber-300">{error}</p> : null}
        <Link href="/" className="text-sm text-blue-300">
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  const missing = embeddedWallets[0]
    ? missingKitAccounts(
        embeddedWallets[0].accounts.map((account) => account.addressFormat),
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Embedded Wallet
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Signed in as {user?.userName || user?.userEmail || "Turnkey user"} ·
            Testnet mode · Mainnet transfers disabled
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => refreshWallets()}
            className="rounded-lg border border-nexus-border px-3 py-1.5 text-sm text-slate-300"
          >
            Refresh wallets
          </button>
          <button
            onClick={() => logout()}
            className="rounded-lg border border-nexus-border px-3 py-1.5 text-sm text-slate-300"
          >
            Log out
          </button>
        </div>
      </div>

      <div className="panel space-y-2 p-4 text-sm text-slate-300">
        <p>{portfolio?.disclaimer}</p>
        <p>Provider: Turnkey Embedded Wallet Kit</p>
        <p>
          Embedded wallets: {embeddedWallets.length} · Connected wallets:{" "}
          {connectedWallets.length}
        </p>
        <p className="metric text-2xl text-white">
          Portfolio:{" "}
          {portfolio?.totalUsd == null
            ? "Unavailable"
            : formatUsd(portfolio.totalUsd)}
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {error}
        </div>
      ) : null}

      {!hasEmbeddedWallet ? (
        <div className="panel space-y-3 p-5">
          <h3 className="font-display text-lg text-white">Create wallet</h3>
          <p className="text-sm text-slate-400">
            Creates one Turnkey wallet with Bitcoin testnet, Ethereum, Solana,
            and Cosmos accounts. Seed phrases are not displayed.
          </p>
          <button
            disabled={busy}
            onClick={createEmbeddedWallet}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            Create embedded wallet
          </button>
        </div>
      ) : missing.length > 0 ? (
        <div className="panel space-y-3 p-5">
          <p className="text-sm text-slate-300">
            This wallet is missing {missing.length} testnet account
            {missing.length === 1 ? "" : "s"}.
          </p>
          <button
            disabled={busy}
            onClick={addMissingAccounts}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            Add missing accounts
          </button>
        </div>
      ) : null}

      <section className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg text-white">Wallets</h3>
          <button
            onClick={() => refreshWallets()}
            className="rounded-lg border border-nexus-border px-3 py-1.5 text-sm"
          >
            Refresh
          </button>
        </div>
        {wallets.length === 0 ? (
          <p className="text-sm text-slate-500">No wallets yet.</p>
        ) : (
          wallets.map((wallet) => (
            <div
              key={wallet.walletId}
              className="rounded-lg border border-nexus-border bg-black/20 p-3 text-sm"
            >
              <p className="text-white">
                {wallet.walletName} · {wallet.source}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {wallet.walletId}
              </p>
              <ul className="mt-2 space-y-1">
                {wallet.accounts.map((account) => (
                  <li
                    key={account.walletAccountId || account.address}
                    className="break-all font-mono text-[11px] text-slate-400"
                  >
                    {account.addressFormat}: {account.address}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="panel space-y-3 p-5">
        <h3 className="font-display text-lg text-white">External wallets</h3>
        <p className="text-sm text-slate-400">
          Native MetaMask and Phantom connections only. WalletConnect stays off
          until a real project ID is configured. Connections stay in this
          browser session.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={() => handleConnectExternalWallet()}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            Connect external wallet
          </button>
          <button
            disabled={busy}
            onClick={loadProviders}
            className="rounded-lg border border-nexus-border px-3 py-2 text-sm disabled:opacity-50"
          >
            List providers
          </button>
        </div>
        {providers.map((row) => (
          <div
            key={`${row.name}-${row.namespace}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-nexus-border p-3 text-sm"
          >
            <div>
              <p className="text-white">
                {row.name} · {row.namespace}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {row.connected.length > 0
                  ? row.connected.join(", ")
                  : "Not connected"}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await connectWalletAccount(row.provider);
                    await refreshWallets();
                    await loadProviders();
                  })
                }
                className="rounded-lg border border-nexus-border px-3 py-1.5 text-sm"
              >
                Connect
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await disconnectWalletAccount(row.provider);
                    await refreshWallets();
                    await loadProviders();
                  })
                }
                className="rounded-lg border border-nexus-border px-3 py-1.5 text-sm"
              >
                Disconnect
              </button>
            </div>
          </div>
        ))}
      </section>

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
            {b.error ? (
              <p className="mt-2 text-[11px] text-amber-300">{b.error}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-4 p-5">
          <h3 className="font-display text-lg text-white">Send</h3>
          <form onSubmit={prepareSend} className="space-y-3">
            <select
              className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm"
              value={sendChain}
              onChange={(e) => setSendChain(e.target.value as WalletChain)}
            >
              <option value="bitcoin">Bitcoin Testnet</option>
              <option value="ethereum">Ethereum Sepolia</option>
              <option value="solana">Solana Devnet</option>
              <option value="cosmos">Cosmos Theta (disabled)</option>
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
              disabled={busy || sendChain === "cosmos"}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Review transfer
            </button>
          </form>
          {pending ? (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-sm">
              <h4 className="font-medium text-white">Approve transaction</h4>
              <ul className="mt-2 space-y-1 text-slate-300">
                <li>Network: {pending.network}</li>
                <li>
                  Amount: {pending.amountDisplay} {pending.asset}
                </li>
                <li>
                  Fee: {pending.feeDisplay} {pending.feeAsset}
                </li>
                <li className="break-all">To: {pending.to}</li>
              </ul>
              <button
                onClick={approveSend}
                disabled={busy}
                className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                Explicitly approve &amp; sign
              </button>
            </div>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={signTestMessage}
            className="rounded-lg border border-nexus-border px-3 py-2 text-sm"
          >
            Sign test message
          </button>
          {messageSig ? (
            <p className="break-all font-mono text-[11px] text-slate-500">
              Message signature: {messageSig}
            </p>
          ) : null}
        </section>

        <section className="panel space-y-4 p-5">
          <h3 className="font-display text-lg text-white">Receive</h3>
          <div className="flex gap-2">
            <select
              className="flex-1 rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm"
              value={receiveChain}
              onChange={(e) => setReceiveChain(e.target.value as WalletChain)}
            >
              <option value="bitcoin">Bitcoin Testnet</option>
              <option value="ethereum">Ethereum Sepolia</option>
              <option value="solana">Solana Devnet</option>
              <option value="cosmos">Cosmos Theta</option>
            </select>
            <button
              type="button"
              onClick={loadReceive}
              disabled={!hasEmbeddedWallet}
              className="rounded-lg border border-nexus-border px-3 py-2 text-sm disabled:opacity-50"
            >
              Show QR
            </button>
          </div>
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
              Deposit addresses appear only after Turnkey provisioning.
            </p>
          )}
        </section>
      </div>

      <section className="panel p-5">
        <h3 className="font-display text-lg text-white">Transaction history</h3>
        <div className="mt-3 space-y-2">
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No transactions yet.</p>
          ) : (
            history.map((tx) => (
              <div
                key={tx.txHash}
                className="rounded-lg border border-nexus-border bg-black/20 p-3 text-sm"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-white">
                    {tx.amountDisplay} {tx.asset} · {tx.network}
                  </span>
                  <span className="uppercase text-xs text-slate-400">
                    {tx.status}
                  </span>
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-slate-500">
                  {tx.txHash} · confirmations: {tx.confirmations ?? "—"}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
