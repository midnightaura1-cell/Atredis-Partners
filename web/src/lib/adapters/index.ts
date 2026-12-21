import { fetchBitcoinSummary } from "./bitcoin";
import { fetchCosmosBundle, fetchIbcClientStates } from "./cosmos";
import { fetchEthereumSummary } from "./ethereum";
import { fetchSolanaSummary } from "./solana";
import type { NetworkCardView } from "./types";
import { fetchMarketQuotes } from "../markets";

function fmt(n: number | null | undefined): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  return new Intl.NumberFormat("en-US").format(n);
}

function quoteFor(
  quotes: Awaited<ReturnType<typeof fetchMarketQuotes>>["quotes"],
  symbol: string,
) {
  return quotes.find((q) => q.symbol.toUpperCase() === symbol.toUpperCase());
}

export async function buildOverview() {
  const [btc, eth, sol, cosmos, markets, ibc] = await Promise.all([
    fetchBitcoinSummary(),
    fetchEthereumSummary(),
    fetchSolanaSummary(),
    fetchCosmosBundle(),
    fetchMarketQuotes(),
    fetchIbcClientStates(),
  ]);

  const networks: NetworkCardView[] = [
    {
      chainId: "bitcoin",
      label: "Bitcoin",
      ticker: "BTC",
      available: btc.available,
      priceUsd: quoteFor(markets.quotes, "BTC")?.priceUsd ?? null,
      change24h: quoteFor(markets.quotes, "BTC")?.change24h ?? null,
      primaryMetricLabel: "Blocks",
      primaryMetricValue: btc.data ? fmt(btc.data.tipHeight) : null,
      secondaryMetricLabel: "Mempool txs",
      secondaryMetricValue: btc.data
        ? fmt(btc.data.mempoolTxCount)
        : null,
      status: btc.available ? "online" : "unavailable",
      source: btc.source,
      error: btc.error,
      consensusModel: btc.consensusModel,
    },
    {
      chainId: "ethereum",
      label: "Ethereum",
      ticker: "ETH",
      available: eth.available,
      priceUsd: quoteFor(markets.quotes, "ETH")?.priceUsd ?? null,
      change24h: quoteFor(markets.quotes, "ETH")?.change24h ?? null,
      primaryMetricLabel: "Blocks",
      primaryMetricValue: eth.data ? fmt(eth.data.latestBlock) : null,
      secondaryMetricLabel: "Gas (wei)",
      secondaryMetricValue: eth.data?.gasPriceWei
        ? BigInt(eth.data.gasPriceWei).toString()
        : null,
      status: eth.available ? "online" : "unavailable",
      source: eth.source,
      error: eth.error,
      consensusModel: eth.consensusModel,
    },
    {
      chainId: "solana",
      label: "Solana",
      ticker: "SOL",
      available: sol.available,
      priceUsd: quoteFor(markets.quotes, "SOL")?.priceUsd ?? null,
      change24h: quoteFor(markets.quotes, "SOL")?.change24h ?? null,
      primaryMetricLabel: "Slot",
      primaryMetricValue: sol.data ? fmt(sol.data.absoluteSlot) : null,
      secondaryMetricLabel: "Txn count",
      secondaryMetricValue: sol.data
        ? fmt(sol.data.transactionCount)
        : null,
      status: sol.available ? "online" : "unavailable",
      source: sol.source,
      error: sol.error,
      consensusModel: sol.consensusModel,
    },
    {
      chainId: "cosmos",
      label: "Cosmos Hub",
      ticker: "ATOM",
      available: cosmos.available,
      priceUsd: quoteFor(markets.quotes, "ATOM")?.priceUsd ?? null,
      change24h: quoteFor(markets.quotes, "ATOM")?.change24h ?? null,
      primaryMetricLabel: "Hub height",
      primaryMetricValue: cosmos.data
        ? fmt(cosmos.data.hub.latestBlockHeight)
        : null,
      secondaryMetricLabel: "SDK chains probed",
      secondaryMetricValue: cosmos.data
        ? String(
            cosmos.data.connectedEndpoints.filter((c) => c.available).length,
          )
        : null,
      status: cosmos.available ? "online" : "unavailable",
      source: cosmos.source,
      error: cosmos.error,
      consensusModel: cosmos.consensusModel,
    },
  ];

  const online = networks.filter((n) => n.status === "online").length;

  return {
    fetchedAt: new Date().toISOString(),
    disclaimer:
      "All network figures are fetched from verified public RPC/REST endpoints or CoinGecko. Unavailable endpoints are shown as unavailable — values are never invented. Nexus Security Lab is independent and not affiliated with Atredis Partners.",
    networks,
    markets,
    cosmosDetail: cosmos,
    ibcClients: ibc,
    health: {
      networksOnline: online,
      networksTotal: networks.length,
      pct: networks.length ? Math.round((online / networks.length) * 1000) / 10 : 0,
    },
  };
}

export {
  fetchBitcoinSummary,
  fetchEthereumSummary,
  fetchSolanaSummary,
  fetchCosmosBundle,
  fetchIbcClientStates,
};
