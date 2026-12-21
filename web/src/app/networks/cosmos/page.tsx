import { NetworkPage } from "@/components/networks/NetworkPage";
import { fetchCosmosBundle, fetchIbcClientStates } from "@/lib/adapters";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CosmosPage() {
  const [cosmos, ibc] = await Promise.all([
    fetchCosmosBundle(),
    fetchIbcClientStates(),
  ]);

  return (
    <NetworkPage
      chainId="cosmos"
      title="Cosmos Ecosystem"
      subtitle="Cosmos Hub (ATOM), Osmosis (OSMO), Celestia (TIA), Injective (INJ), other Cosmos SDK chains, IBC channels/connections, ICS-20 transfers, and relayer-oriented monitoring — without a universal bridge."
      consensus="CometBFT · Cosmos SDK · IBC/ICS-20 (per channel version)"
      available={cosmos.available}
      source={cosmos.source}
      error={cosmos.error}
      metrics={[
        {
          label: "Hub chain ID",
          value: cosmos.data?.hub.chainId ?? "Unavailable",
        },
        {
          label: "Hub height",
          value: cosmos.data
            ? formatNumber(cosmos.data.hub.latestBlockHeight)
            : "Unavailable",
        },
        {
          label: "Probed SDK chains online",
          value: cosmos.data
            ? String(
                cosmos.data.connectedEndpoints.filter((c) => c.available)
                  .length,
              )
            : "Unavailable",
        },
        {
          label: "IBC clients (pagination total)",
          value: ibc.available ? formatNumber(ibc.count) : "Unavailable",
        },
      ]}
      sections={[
        {
          title: "Connected chain probes",
          body: (
            <ul className="space-y-2">
              {(cosmos.data?.connectedEndpoints ?? []).map((c) => (
                <li
                  key={c.name}
                  className="flex justify-between gap-3 border-b border-nexus-border/60 pb-2"
                >
                  <span>
                    {c.name}{" "}
                    <span className="text-slate-500">({c.chainIdHint})</span>
                  </span>
                  <span className="metric">
                    {c.available
                      ? formatNumber(c.latestBlockHeight)
                      : c.error || "Unavailable"}
                  </span>
                </li>
              ))}
            </ul>
          ),
        },
        {
          title: "ICS-20 / IBC posture",
          body: (
            <p>
              ICS-20 fungible transfers and ics20-2 features (multi-denom,
              path forwarding, protobuf packet data) are researched per IBC
              channel version. See the verified Atredis ICS20 v2 assessment in
              the audit archive — cited independently, not as an endorsement or
              partnership. This platform does not implement an insecure universal
              bridge.
            </p>
          ),
        },
      ]}
    />
  );
}
