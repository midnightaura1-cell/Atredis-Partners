import Link from "next/link";
import type { NetworkCardView } from "@/lib/adapters/types";
import { formatPct, formatUsd } from "@/lib/format";

export function NetworkCard({ network }: { network: NetworkCardView }) {
  const changeTone =
    network.change24h == null
      ? "text-slate-400"
      : network.change24h >= 0
        ? "text-emerald-400"
        : "text-red-400";

  return (
    <Link
      href={`/networks/${network.chainId}`}
      className="panel block p-4 transition hover:border-blue-500/40 hover:shadow-[0_0_30px_rgba(59,130,246,0.12)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-white">{network.label}</div>
          <div className="text-xs text-slate-500">{network.ticker}</div>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${
            network.status === "online"
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-red-500/15 text-red-300"
          }`}
        >
          {network.status}
        </span>
      </div>

      <div className="mt-4 metric text-2xl font-semibold text-white">
        {formatUsd(network.priceUsd)}
      </div>
      <div className={`mt-1 text-sm ${changeTone}`}>
        {formatPct(network.change24h)}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-nexus-border pt-3 text-xs">
        <div>
          <div className="text-slate-500">{network.primaryMetricLabel}</div>
          <div className="metric mt-1 text-sm text-slate-200">
            {network.primaryMetricValue ?? "Unavailable"}
          </div>
        </div>
        <div>
          <div className="text-slate-500">{network.secondaryMetricLabel}</div>
          <div className="metric mt-1 truncate text-sm text-slate-200">
            {network.secondaryMetricValue ?? "Unavailable"}
          </div>
        </div>
      </div>
      {network.error ? (
        <p className="mt-3 text-[11px] text-amber-300/90">{network.error}</p>
      ) : null}
    </Link>
  );
}
