import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { fetchMarketQuotes } from "@/lib/markets";
import { formatNumber, formatPct, formatUsd } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TokensPage() {
  const markets = await fetchMarketQuotes();
  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Token Intelligence
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Quotes are pulled from CoinGecko&apos;s public markets API. Missing
            rows mean the upstream quote was unavailable — values are never
            invented. ERC-20 / SPL discovery remains chain-adapter scoped.
          </p>
        </div>
        {!markets.available ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {markets.error || "Market data unavailable"}
          </div>
        ) : null}
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-nexus-border text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Price (USD)</th>
                <th className="px-4 py-3">24h</th>
                <th className="px-4 py-3">Market cap</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {markets.quotes.map((q) => (
                <tr key={q.id} className="border-t border-nexus-border/80">
                  <td className="px-4 py-3">
                    <div className="text-white">{q.name}</div>
                    <div className="text-xs text-slate-500">{q.symbol}</div>
                  </td>
                  <td className="metric px-4 py-3">{formatUsd(q.priceUsd)}</td>
                  <td
                    className={`px-4 py-3 ${
                      (q.change24h ?? 0) >= 0
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {formatPct(q.change24h)}
                  </td>
                  <td className="metric px-4 py-3">
                    {formatUsd(q.marketCapUsd)}
                  </td>
                  <td className="px-4 py-3 text-xs uppercase">
                    {q.available ? (
                      <span className="text-emerald-400">verified</span>
                    ) : (
                      <span className="text-amber-300">unavailable</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">
          Fetched {markets.fetchedAt} · tracked assets:{" "}
          {formatNumber(markets.quotes.length)}
        </p>
        <Link href="/" className="text-sm text-blue-300">
          ← Overview
        </Link>
      </div>
    </AppShell>
  );
}
