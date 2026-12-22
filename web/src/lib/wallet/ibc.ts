/**
 * Cosmos Hub IBC reads. Channel and denom data come from live REST only.
 */
import { bech32 } from "bech32";
import { fetchWithTimeout } from "../http";
import { formatAtomic } from "./amounts";
import { CHAIN_CONFIGS } from "./config";

const CFG = CHAIN_CONFIGS.cosmos;

export const HUB_TRANSFER_CHANNELS = [
  "channel-141",
  "channel-569",
  "channel-750",
  "channel-1",
  "channel-207",
  "channel-293",
  "channel-536",
] as const;

export type IbcChannel = {
  channelId: string;
  state: string;
  counterpartyChannelId: string;
  counterpartyPortId: string;
  chainId: string | null;
  open: boolean;
  source: string;
};

export type HubTokenBalance = {
  denom: string;
  atomic: string;
  display: string | null;
  decimals: number | null;
  baseDenom: string | null;
  path: string | null;
  ibc: boolean;
  source: string;
};

async function getJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const res = await fetchWithTimeout(url, {
    timeoutMs,
    revalidate: 15,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return (await res.json()) as T;
}

export function validateIbcReceiver(address: string): void {
  const value = address.trim();
  try {
    const decoded = bech32.decode(value);
    if (!decoded.prefix || decoded.words.length === 0) {
      throw new Error("Invalid IBC receiver");
    }
  } catch {
    throw new Error("Invalid IBC receiver address");
  }
}

export function denomHash(denom: string): string | null {
  const value = denom.trim();
  if (!value.startsWith("ibc/")) return null;
  const hash = value.slice(4);
  if (!/^[0-9A-Fa-f]{64}$/.test(hash)) return null;
  return hash.toUpperCase();
}

export async function fetchTransferChannel(
  channelId: string,
): Promise<IbcChannel> {
  if (!/^channel-\d+$/.test(channelId)) {
    throw new Error("IBC channel id must look like channel-141");
  }
  const source = `${CFG.rpcUrl}/ibc/core/channel/v1/channels/${channelId}/ports/transfer`;
  const data = await getJson<{
    channel?: {
      state?: string;
      counterparty?: { port_id?: string; channel_id?: string };
      connection_hops?: string[];
    };
  }>(source);
  const channel = data.channel;
  if (!channel?.state) {
    throw new Error(`Transfer channel ${channelId} was not returned`);
  }
  let chainId: string | null = null;
  const connectionId = channel.connection_hops?.[0];
  if (connectionId) {
    try {
      const connection = await getJson<{
        connection?: { client_id?: string };
      }>(`${CFG.rpcUrl}/ibc/core/connection/v1/connections/${connectionId}`);
      const clientId = connection.connection?.client_id;
      if (clientId) {
        const state = await getJson<{
          client_state?: { chain_id?: string };
        }>(`${CFG.rpcUrl}/ibc/core/client/v1/client_states/${clientId}`);
        chainId = state.client_state?.chain_id ?? null;
      }
    } catch {
      chainId = null;
    }
  }
  return {
    channelId,
    state: channel.state,
    counterpartyChannelId: channel.counterparty?.channel_id ?? "",
    counterpartyPortId: channel.counterparty?.port_id ?? "",
    chainId,
    open: channel.state === "STATE_OPEN",
    source,
  };
}

export async function listOpenTransferChannels(): Promise<{
  available: boolean;
  channels: IbcChannel[];
  error?: string;
}> {
  const channels: IbcChannel[] = [];
  const errors: string[] = [];
  await Promise.all(
    HUB_TRANSFER_CHANNELS.map(async (channelId) => {
      try {
        const channel = await fetchTransferChannel(channelId);
        if (channel.open) channels.push(channel);
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `Channel ${channelId} unavailable`,
        );
      }
    }),
  );
  channels.sort((a, b) => a.channelId.localeCompare(b.channelId));
  if (channels.length === 0) {
    return {
      available: false,
      channels: [],
      error: errors[0] || "No open IBC transfer channels returned",
    };
  }
  return { available: true, channels };
}

async function resolveIbcDenom(denom: string): Promise<{
  baseDenom: string | null;
  path: string | null;
}> {
  const hash = denomHash(denom);
  if (!hash) return { baseDenom: null, path: null };
  const data = await getJson<{
    denom?: {
      base?: string;
      trace?: Array<{ port_id?: string; channel_id?: string }>;
    };
  }>(`${CFG.rpcUrl}/ibc/apps/transfer/v1/denoms/${hash}`);
  const trace = data.denom?.trace ?? [];
  const path =
    trace.length > 0
      ? trace
          .map((hop) => `${hop.port_id ?? "?"}/${hop.channel_id ?? "?"}`)
          .join(" → ")
      : null;
  return {
    baseDenom: data.denom?.base ?? null,
    path,
  };
}

export async function fetchHubBalances(address: string): Promise<{
  available: boolean;
  tokens: HubTokenBalance[];
  source: string;
  error?: string;
}> {
  const source = `${CFG.rpcUrl}/cosmos/bank/v1beta1/balances/${address}`;
  try {
    const data = await getJson<{
      balances?: Array<{ denom?: string; amount?: string }>;
    }>(source);
    const rows = data.balances ?? [];
    const tokens = await Promise.all(
      rows.map(async (row) => {
        const denom = row.denom ?? "";
        const atomic = row.amount ?? "0";
        const ibc = denom.startsWith("ibc/");
        let baseDenom: string | null = denom === "uatom" ? "uatom" : null;
        let path: string | null = null;
        if (ibc) {
          try {
            const resolved = await resolveIbcDenom(denom);
            baseDenom = resolved.baseDenom;
            path = resolved.path;
          } catch {
            baseDenom = null;
            path = null;
          }
        }
        const decimals = denom === "uatom" || baseDenom === "uatom" ? 6 : null;
        return {
          denom,
          atomic,
          display:
            decimals == null ? null : formatAtomic(BigInt(atomic), decimals),
          decimals,
          baseDenom,
          path,
          ibc,
          source,
        } satisfies HubTokenBalance;
      }),
    );
    return { available: true, tokens, source };
  } catch (error) {
    return {
      available: false,
      tokens: [],
      source,
      error: error instanceof Error ? error.message : "Hub balances unavailable",
    };
  }
}

export async function fetchDenomBalance(
  address: string,
  denom: string,
): Promise<{ available: boolean; atomic: string | null; source: string; error?: string }> {
  const source = `${CFG.rpcUrl}/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=${encodeURIComponent(denom)}`;
  try {
    const data = await getJson<{ balance?: { amount?: string } }>(source);
    return {
      available: true,
      atomic: data.balance?.amount ?? "0",
      source,
    };
  } catch (error) {
    return {
      available: false,
      atomic: null,
      source,
      error: error instanceof Error ? error.message : "Denom balance unavailable",
    };
  }
}
