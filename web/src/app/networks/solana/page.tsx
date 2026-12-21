import { NetworkPage } from "@/components/networks/NetworkPage";
import { fetchSolanaSummary } from "@/lib/adapters";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SolanaPage() {
  const sol = await fetchSolanaSummary();
  return (
    <NetworkPage
      chainId="solana"
      title="Solana"
      subtitle="SOL network monitoring, SPL token discovery, slot/transaction monitoring, program analysis, and account activity research."
      consensus="Solana runtime · Slot-based progression · Programs/accounts"
      available={sol.available}
      source={sol.source}
      error={sol.error}
      metrics={[
        {
          label: "Absolute slot",
          value: sol.data ? formatNumber(sol.data.absoluteSlot) : "Unavailable",
        },
        {
          label: "Block height",
          value:
            sol.data?.blockHeight != null
              ? formatNumber(sol.data.blockHeight)
              : "Unavailable",
        },
        {
          label: "Epoch",
          value:
            sol.data?.epoch != null
              ? formatNumber(sol.data.epoch)
              : "Unavailable",
        },
        {
          label: "Transaction count",
          value:
            sol.data?.transactionCount != null
              ? formatNumber(sol.data.transactionCount)
              : "Unavailable",
        },
      ]}
      sections={[
        {
          title: "Monitoring scope",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>Slots and epoch info from Solana JSON-RPC</li>
              <li>SPL token research surfaces</li>
              <li>Program / account activity (read-only)</li>
              <li>Unavailable RPC results are shown as unavailable</li>
            </ul>
          ),
        },
        {
          title: "Security research",
          body: (
            <p>
              Solana program semantics are not interchangeable with EVM
              contracts. This dashboard keeps Solana verification isolated from
              Bitcoin, Ethereum, and Cosmos adapters.
            </p>
          ),
        },
      ]}
    />
  );
}
