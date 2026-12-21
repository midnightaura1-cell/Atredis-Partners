import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { fetchCosmosBundle, fetchIbcClientStates } from "@/lib/adapters";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CrossChainPage() {
  const [cosmos, ibc] = await Promise.all([
    fetchCosmosBundle(),
    fetchIbcClientStates(),
  ]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Cross-Chain Analytics
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Cross-chain views correlate separately verified feeds. IBC/ICS-20
            activity is Cosmos-scoped. This platform intentionally does{" "}
            <strong className="font-medium text-slate-200">
              not
            </strong>{" "}
            implement a universal bridge or shared custody path across Bitcoin,
            Ethereum, Solana, and Cosmos.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="panel p-4">
            <div className="text-xs uppercase text-slate-500">
              Cosmos Hub height
            </div>
            <div className="metric mt-2 text-2xl text-white">
              {cosmos.data
                ? formatNumber(cosmos.data.hub.latestBlockHeight)
                : "Unavailable"}
            </div>
          </div>
          <div className="panel p-4">
            <div className="text-xs uppercase text-slate-500">
              IBC clients (Hub)
            </div>
            <div className="metric mt-2 text-2xl text-white">
              {ibc.available ? formatNumber(ibc.count) : "Unavailable"}
            </div>
          </div>
          <div className="panel p-4">
            <div className="text-xs uppercase text-slate-500">
              SDK chains probed online
            </div>
            <div className="metric mt-2 text-2xl text-white">
              {cosmos.data
                ? cosmos.data.connectedEndpoints.filter((c) => c.available)
                    .length
                : "—"}
            </div>
          </div>
        </div>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">
            Correlation rules
          </h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-300">
            <li>
              Bitcoin tip / mempool never mixed with EVM account state.
            </li>
            <li>
              Solana slots are not treated as Ethereum blocks.
            </li>
            <li>
              IBC channel version (ics20-1 vs ics20-2) gates transfer semantics.
            </li>
            <li>
              Path forwarding research cites verified audits; no automated
              multi-hop bridge execution.
            </li>
          </ul>
        </section>

        <Link href="/networks/cosmos" className="text-sm text-blue-300">
          Open Cosmos dashboard →
        </Link>
      </div>
    </AppShell>
  );
}
