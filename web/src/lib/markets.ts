/**
 * Market quotes from CoinGecko public API.
 * Never invent prices — unavailable quotes stay null.
 */
import type { MarketQuote } from "./adapters/types";
import { fetchWithTimeout } from "./http";

const COINGECKO = "https://api.coingecko.com/api/v3";

const ASSETS: Array<{
  id: string;
  symbol: string;
  name: string;
}> = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "solana", symbol: "SOL", name: "Solana" },
  { id: "cosmos", symbol: "ATOM", name: "Cosmos Hub" },
  { id: "osmosis", symbol: "OSMO", name: "Osmosis" },
  { id: "celestia", symbol: "TIA", name: "Celestia" },
  { id: "injective-protocol", symbol: "INJ", name: "Injective" },
];

type GeckoMarket = {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  market_cap: number | null;
};

export async function fetchMarketQuotes(): Promise<{
  available: boolean;
  source: string;
  fetchedAt: string;
  quotes: MarketQuote[];
  error?: string;
}> {
  const fetchedAt = new Date().toISOString();
  const ids = ASSETS.map((a) => a.id).join(",");
  const url = `${COINGECKO}/coins/markets?vs_currency=usd&ids=${ids}&price_change_percentage=24h`;
  try {
    const res = await fetchWithTimeout(url, {
      timeoutMs: 4000,
      revalidate: 90,
      headers: { accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from CoinGecko`);
    }
    const rows = (await res.json()) as GeckoMarket[];
    if (!Array.isArray(rows)) {
      throw new Error("Unexpected CoinGecko response");
    }
    const byId = new Map(rows.map((r) => [r.id, r]));
    const quotes: MarketQuote[] = ASSETS.map((asset) => {
      const row = byId.get(asset.id);
      if (!row || row.current_price == null) {
        return {
          id: asset.id,
          symbol: asset.symbol,
          name: asset.name,
          priceUsd: null,
          change24h: null,
          marketCapUsd: null,
          available: false,
          source: url,
          error: "Quote unavailable from CoinGecko",
        };
      }
      return {
        id: asset.id,
        symbol: asset.symbol,
        name: asset.name,
        priceUsd: row.current_price,
        change24h: row.price_change_percentage_24h,
        marketCapUsd: row.market_cap,
        available: true,
        source: url,
      };
    });
    return {
      available: quotes.some((q) => q.available),
      source: url,
      fetchedAt,
      quotes,
    };
  } catch (error) {
    return {
      available: false,
      source: url,
      fetchedAt,
      quotes: ASSETS.map((asset) => ({
        id: asset.id,
        symbol: asset.symbol,
        name: asset.name,
        priceUsd: null,
        change24h: null,
        marketCapUsd: null,
        available: false,
        source: url,
        error: error instanceof Error ? error.message : "Market fetch failed",
      })),
      error: error instanceof Error ? error.message : "Market fetch failed",
    };
  }
}
