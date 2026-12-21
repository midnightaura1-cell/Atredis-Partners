import { NetworkPage } from "@/components/networks/NetworkPage";
import { fetchEthereumSummary } from "@/lib/adapters";
import { formatNumber, shortHash } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function EthereumPage() {
  const eth = await fetchEthereumSummary();
  return (
    <NetworkPage
      chainId="ethereum"
      title="Ethereum"
      subtitle="ETH network monitoring, ERC-20 discovery surfaces, smart contract analysis hooks, gas/transaction monitoring, and contract verification research."
      consensus="Proof-of-Stake · Account model · EVM"
      available={eth.available}
      source={eth.source}
      error={eth.error}
      metrics={[
        {
          label: "Latest block",
          value: eth.data ? formatNumber(eth.data.latestBlock) : "Unavailable",
        },
        {
          label: "Block hash",
          value: eth.data
            ? shortHash(eth.data.latestBlockHash, 12)
            : "Unavailable",
        },
        {
          label: "Gas price (wei)",
          value: eth.data?.gasPriceWei
            ? BigInt(eth.data.gasPriceWei).toString()
            : "Unavailable",
        },
        {
          label: "Chain ID",
          value: eth.data?.chainIdHex
            ? String(Number.parseInt(eth.data.chainIdHex, 16))
            : "Unavailable",
        },
      ]}
      sections={[
        {
          title: "Monitoring scope",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>Canonical tip via public Ethereum JSON-RPC</li>
              <li>Gas price sampling for fee pressure</li>
              <li>ERC-20 / contract verification workflows (research)</li>
              <li>No fabricated token lists when explorers are offline</li>
            </ul>
          ),
        },
        {
          title: "Security research",
          body: (
            <p>
              EVM assumptions apply only here. Solana programs, Bitcoin UTXOs,
              and Cosmos modules are handled by separate adapters with their own
              verification models.
            </p>
          ),
        },
      ]}
    />
  );
}
