import { cookies } from "next/headers";
import { getSessionUser, SESSION_COOKIE } from "@/lib/wallet/auth";
import { CHAIN_INTEGRATION_STATUS } from "@/lib/wallet/chains";
import {
  MAINNET_TRANSFERS_ENABLED,
  walletSignerReady,
  WALLET_NETWORK_MODE,
} from "@/lib/wallet/config";
import { listUserAccounts } from "@/lib/wallet/portfolio";

export const dynamic = "force-dynamic";

export async function GET() {
  const jar = await cookies();
  const user = await getSessionUser(jar.get(SESSION_COOKIE)?.value);
  if (!user) {
    return Response.json({ ok: false, user: null }, { status: 401 });
  }
  const accounts = await listUserAccounts(user.id);
  return Response.json({
    ok: true,
    user,
    accounts,
    providerConfigured: walletSignerReady(),
    networkMode: WALLET_NETWORK_MODE,
    mainnetTransfersEnabled: MAINNET_TRANSFERS_ENABLED,
    integration: CHAIN_INTEGRATION_STATUS,
  });
}
