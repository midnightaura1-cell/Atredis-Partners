import Link from "next/link";
import type { buildOverview } from "@/lib/adapters";
import type { AuditReport } from "@/lib/audits";
import { formatNumber, formatPct, formatUsd } from "@/lib/format";
import { NetworkCard } from "./NetworkCard";

type Overview = Awaited<ReturnType<typeof buildOverview>>;

export function OverviewDashboard({
  overview,
  audits,
}: {
  overview: Overview;
  audits: AuditReport[];
}) {
  const verifiedFindings = audits.reduce(
    (acc, a) => ({
      critical: acc.critical + (a.verified ? a.critical_count : 0),
      high: acc.high + (a.verified ? a.high_count : 0),
      medium: acc.medium + (a.verified ? a.medium_count : 0),
      low: acc.low + (a.verified ? a.low_count : 0),
    }),
    { critical: 0, high: 0, medium: 0, low: 0 },
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-white">
            Unified Multichain Overview
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            {overview.disclaimer}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <Link
            href="/nexus-wallet"
            target="_blank"
            className="rounded-lg border border-nexus-border px-3 py-1.5 text-cyan-300"
          >
            Open wallet window
          </Link>
          <span>
            Last fetch:{" "}
            <span className="font-mono text-slate-300">{overview.fetchedAt}</span>
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {overview.networks.map((n) => (
          <NetworkCard key={n.chainId} network={n} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <section className="panel xl:col-span-3 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg text-white">
              Global Network Health
            </h3>
            <span className="metric text-2xl text-cyan-300">
              {overview.health.pct}%
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Share of probed ecosystems currently returning verified public data
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {overview.networks.map((n) => (
              <div
                key={n.chainId}
                className="flex items-center justify-between rounded-lg border border-nexus-border bg-black/20 px-3 py-2"
              >
                <span className="text-sm text-slate-200">{n.label}</span>
                <span
                  className={`text-xs uppercase ${
                    n.status === "online"
                      ? "text-emerald-400"
                      : "text-red-400"
                  }`}
                >
                  {n.status}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-slate-500">Networks online</div>
              <div className="metric mt-1 text-xl text-white">
                {overview.health.networksOnline}/
                {overview.health.networksTotal}
              </div>
            </div>
            <div>
              <div className="text-slate-500">IBC clients (Hub)</div>
              <div className="metric mt-1 text-xl text-white">
                {overview.ibcClients.available
                  ? formatNumber(overview.ibcClients.count)
                  : "Unavailable"}
              </div>
            </div>
          </div>
        </section>

        <section className="panel xl:col-span-2 p-5">
          <h3 className="font-display text-lg text-white">Market Overview</h3>
          <p className="mt-1 text-xs text-slate-500">
            Source: CoinGecko public markets API
            {!overview.markets.available ? " · currently unavailable" : ""}
          </p>
          <ul className="mt-4 space-y-3">
            {overview.markets.quotes.slice(0, 4).map((q) => (
              <li
                key={q.id}
                className="flex items-center justify-between border-b border-nexus-border/70 pb-2 last:border-0"
              >
                <div>
                  <div className="text-sm text-white">{q.name}</div>
                  <div className="text-xs text-slate-500">{q.symbol}</div>
                </div>
                <div className="text-right">
                  <div className="metric text-sm text-slate-100">
                    {formatUsd(q.priceUsd)}
                  </div>
                  <div
                    className={`text-xs ${
                      (q.change24h ?? 0) >= 0
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {formatPct(q.change24h)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="panel p-5 xl:col-span-1">
          <h3 className="font-display text-lg text-white">
            Top Tokens by Market Cap
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">Asset</th>
                  <th className="pb-2 font-medium">Price</th>
                  <th className="pb-2 font-medium">24h</th>
                </tr>
              </thead>
              <tbody>
                {overview.markets.quotes.slice(0, 5).map((q) => (
                  <tr key={q.id} className="border-t border-nexus-border/80">
                    <td className="py-2.5 text-slate-200">
                      {q.name}
                      <div className="text-xs text-slate-500">{q.symbol}</div>
                    </td>
                    <td className="metric py-2.5">{formatUsd(q.priceUsd)}</td>
                    <td
                      className={`py-2.5 ${
                        (q.change24h ?? 0) >= 0
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {formatPct(q.change24h)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Link
            href="/tokens"
            className="mt-3 inline-block text-sm text-blue-300 hover:text-blue-200"
          >
            Open token intelligence →
          </Link>
        </section>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">
            Cosmos / IBC Snapshot
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Separate CometBFT endpoints — no universal bridge
          </p>
          <ul className="mt-4 space-y-2">
            {(overview.cosmosDetail.data?.connectedEndpoints ?? []).map((c) => (
              <li
                key={c.name}
                className="flex items-center justify-between rounded-lg border border-nexus-border bg-black/20 px-3 py-2 text-sm"
              >
                <div>
                  <div className="text-slate-200">{c.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {c.chainIdHint}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`text-xs uppercase ${
                      c.available ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {c.available ? "online" : "unavailable"}
                  </div>
                  <div className="metric text-xs text-slate-300">
                    {c.available
                      ? formatNumber(c.latestBlockHeight)
                      : "—"}
                  </div>
                </div>
              </li>
            ))}
            {!overview.cosmosDetail.available ? (
              <li className="text-sm text-amber-300">
                {overview.cosmosDetail.error || "Cosmos endpoints unavailable"}
              </li>
            ) : null}
          </ul>
          <Link
            href="/networks/cosmos"
            className="mt-3 inline-block text-sm text-blue-300 hover:text-blue-200"
          >
            Cosmos dashboard →
          </Link>
        </section>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">
            Atredis Research Archive
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Verified public audit findings only · independent citation, not a
            partnership
          </p>
          <ul className="mt-4 space-y-3">
            {audits.map((a) => (
              <li
                key={a.id}
                className="rounded-lg border border-nexus-border bg-black/20 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/audits/${a.id}`}
                    className="text-sm text-blue-200 hover:text-blue-100"
                  >
                    {a.title}
                  </Link>
                  {a.verified ? (
                    <span className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] uppercase text-emerald-300">
                      Verified
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {a.published_on} · Findings: {a.finding_count}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 text-xs text-slate-500">
            Archive totals (verified): C {verifiedFindings.critical} · H{" "}
            {verifiedFindings.high} · M {verifiedFindings.medium} · L{" "}
            {verifiedFindings.low}
          </div>
        </section>
      </div>
    </div>
  );
}
