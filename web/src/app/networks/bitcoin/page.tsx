import { NetworkPage } from "@/components/networks/NetworkPage";
import { fetchBitcoinSummary } from "@/lib/adapters";
import { formatNumber, shortHash } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function BitcoinPage() {
  const btc = await fetchBitcoinSummary();
  return (
    <NetworkPage
      chainId="bitcoin"
      title="Bitcoin"
      subtitle="BTC network monitoring, blocks/transactions, mempool, UTXO-oriented analysis, and protocol security research. Proof-of-Work tip is probabilistic until confirmations accumulate."
      consensus="Proof-of-Work · UTXO accounting (not account-based)"
      available={btc.available}
      source={btc.source}
      error={btc.error}
      metrics={[
        {
          label: "Tip height",
          value: btc.data ? formatNumber(btc.data.tipHeight) : "Unavailable",
        },
        {
          label: "Tip hash",
          value: btc.data ? shortHash(btc.data.tipHash, 12) : "Unavailable",
        },
        {
          label: "Mempool txs",
          value:
            btc.data?.mempoolTxCount != null
              ? formatNumber(btc.data.mempoolTxCount)
              : "Unavailable",
        },
        {
          label: "Mempool vsize",
          value:
            btc.data?.mempoolVsize != null
              ? formatNumber(btc.data.mempoolVsize)
              : "Unavailable",
        },
      ]}
      sections={[
        {
          title: "Monitoring scope",
          body: (
            <ul className="list-disc space-y-1 pl-5">
              <li>Blocks and confirmed transactions via Blockstream API</li>
              <li>Mempool outputs are unconfirmed and are not counted as balance</li>
              <li>Chain-tip inclusion stays probabilistic until 6 confirmations</li>
              <li>Address activity lookups (read-only public explorers)</li>
              <li>UTXO model research notes — no invented balances</li>
            </ul>
          ),
        },
        {
          title: "Security research",
          body: (
            <p>
              Bitcoin analysis stays in the UTXO/PoW domain. Cross-chain pages
              never flatten Bitcoin state into EVM or Cosmos semantics, and this
              platform does not implement a bridge that moves BTC custody.
            </p>
          ),
        },
      ]}
    />
  );
}
