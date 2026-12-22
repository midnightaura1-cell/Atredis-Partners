import {
  CHAIN_CONFIGS,
  MAINNET_TRANSFERS_ENABLED,
  turnkeyKitPublicConfig,
  WALLET_NETWORK_MODE,
} from "@/lib/wallet/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const kit = turnkeyKitPublicConfig();
  return Response.json({
    ok: true,
    kitReady: kit.kitReady,
    organizationId: kit.organizationId,
    authProxyConfigId: kit.authProxyConfigId,
    networkMode: WALLET_NETWORK_MODE,
    mainnetTransfersEnabled: MAINNET_TRANSFERS_ENABLED,
    rpc: {
      ethereum: CHAIN_CONFIGS.ethereum.rpcUrl,
      solana: CHAIN_CONFIGS.solana.rpcUrl,
      bitcoin: CHAIN_CONFIGS.bitcoin.rpcUrl,
      cosmos: CHAIN_CONFIGS.cosmos.rpcUrl,
    },
    missing: [
      kit.organizationId ? null : "TURNKEY_ORGANIZATION_ID",
      kit.authProxyConfigId ? null : "TURNKEY_AUTH_PROXY_CONFIG_ID",
    ].filter(Boolean),
  });
}
