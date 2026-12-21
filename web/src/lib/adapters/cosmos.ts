/**
 * Cosmos adapter — CometBFT / Cosmos SDK + IBC/ICS-20 awareness.
 * Each chain endpoint is queried separately. No universal bridge.
 */
import { fetchWithTimeout } from "../http";
import type {
  AdapterResult,
  CosmosChainSummary,
  CosmosHubBundle,
} from "./types";

type Endpoint = {
  name: string;
  rest: string;
  chainIdHint: string;
};

const ENDPOINTS: Endpoint[] = [
  {
    name: "Cosmos Hub",
    rest: process.env.COSMOS_HUB_REST?.trim() || "https://cosmos-rest.publicnode.com",
    chainIdHint: "cosmoshub-4",
  },
  {
    name: "Osmosis",
    rest: process.env.OSMOSIS_REST?.trim() || "https://osmosis-rest.publicnode.com",
    chainIdHint: "osmosis-1",
  },
  {
    name: "Celestia",
    rest: process.env.CELESTIA_REST?.trim() || "https://celestia-rest.publicnode.com",
    chainIdHint: "celestia",
  },
  {
    name: "Injective",
    rest: process.env.INJECTIVE_REST?.trim() || "https://injective-rest.publicnode.com",
    chainIdHint: "injective-1",
  },
];

async function fetchStatus(rest: string): Promise<CosmosChainSummary> {
  const url = `${rest.replace(/\/$/, "")}/cosmos/base/tendermint/v1beta1/blocks/latest`;
  const res = await fetchWithTimeout(url, {
    timeoutMs: 4000,
    revalidate: 45,
    headers: { accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  const body = (await res.json()) as {
    block?: {
      header?: {
        height?: string;
        time?: string;
        chain_id?: string;
      };
    };
  };
  const heightRaw = body.block?.header?.height;
  const height = heightRaw ? Number.parseInt(heightRaw, 10) : NaN;
  if (!Number.isFinite(height)) {
    throw new Error("Invalid Cosmos block height");
  }
  return {
    chainId: body.block?.header?.chain_id || "unknown",
    latestBlockHeight: height,
    latestBlockTime: body.block?.header?.time,
  };
}

export async function fetchCosmosBundle(): Promise<
  AdapterResult<CosmosHubBundle>
> {
  const fetchedAt = new Date().toISOString();
  const source = ENDPOINTS.map((e) => e.rest).join(", ");
  try {
    const results = await Promise.all(
      ENDPOINTS.map(async (endpoint) => {
        try {
          const summary = await fetchStatus(endpoint.rest);
          return {
            endpoint,
            summary,
            available: true as const,
          };
        } catch (error) {
          return {
            endpoint,
            available: false as const,
            error: error instanceof Error ? error.message : "fetch failed",
          };
        }
      }),
    );

    const hub = results[0];
    if (!hub || !hub.available) {
      return {
        available: false,
        chainId: "cosmos",
        source,
        fetchedAt,
        consensusModel: "cometbft-cosmos-sdk",
        error:
          hub && !hub.available
            ? hub.error
            : "Cosmos Hub endpoint unavailable",
      };
    }

    return {
      available: true,
      chainId: "cosmos",
      source,
      fetchedAt,
      consensusModel: "cometbft-cosmos-sdk",
      data: {
        hub: hub.summary,
        connectedEndpoints: results.map((r) =>
          r.available
            ? {
                name: r.endpoint.name,
                chainIdHint: r.endpoint.chainIdHint,
                available: true,
                latestBlockHeight: r.summary.latestBlockHeight,
              }
            : {
                name: r.endpoint.name,
                chainIdHint: r.endpoint.chainIdHint,
                available: false,
                error: r.error,
              },
        ),
      },
    };
  } catch (error) {
    return {
      available: false,
      chainId: "cosmos",
      source,
      fetchedAt,
      consensusModel: "cometbft-cosmos-sdk",
      error: error instanceof Error ? error.message : "Cosmos fetch failed",
    };
  }
}

export async function fetchIbcClientStates(restBase?: string): Promise<{
  available: boolean;
  count: number | null;
  source: string;
  error?: string;
}> {
  const rest =
    restBase?.trim() ||
    process.env.COSMOS_HUB_REST?.trim() ||
    "https://cosmos-rest.publicnode.com";
  const url = `${rest.replace(/\/$/, "")}/ibc/core/client/v1/client_states?pagination.limit=1`;
  try {
    const res = await fetchWithTimeout(url, {
      timeoutMs: 4000,
      revalidate: 60,
      headers: { accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      pagination?: { total?: string };
      client_states?: unknown[];
    };
    const total = body.pagination?.total
      ? Number.parseInt(body.pagination.total, 10)
      : null;
    return {
      available: true,
      count: Number.isFinite(total as number) ? total : null,
      source: url,
    };
  } catch (error) {
    return {
      available: false,
      count: null,
      source: url,
      error: error instanceof Error ? error.message : "IBC query failed",
    };
  }
}
