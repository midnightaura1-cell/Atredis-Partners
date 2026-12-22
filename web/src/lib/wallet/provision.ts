import { sql } from "../db";
import { writeAudit } from "./audit";
import { CHAIN_CONFIGS } from "./config";
import { newId } from "./crypto";
import { mpcProvider } from "./turnkey";

export async function provisionWalletForUser(userId: string): Promise<void> {
  if (!mpcProvider.isConfigured()) {
    await sql(
      `update wallet_users
       set wallet_status = 'unprovisioned',
           wallet_error = $2
       where id = $1`,
      [
        userId,
        "Turnkey MPC credentials are not configured. Wallet addresses are not created until the provider is connected.",
      ],
    );
    await writeAudit({
      userId,
      action: "wallet_provision_skipped",
      detail: { reason: "turnkey_unconfigured" },
    });
    return;
  }

  try {
    const created = await mpcProvider.createUserWallet(`nexus-${userId}`);
    await sql(
      `update wallet_users
       set provider_wallet_id = $2,
           wallet_status = 'provisioned',
           wallet_error = null
       where id = $1`,
      [userId, created.walletId],
    );

    for (const account of created.accounts) {
      const network = CHAIN_CONFIGS[account.chain].network;
      await sql(
        `insert into wallet_accounts
           (id, user_id, chain, network, address, derivation_path, address_format, curve)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (user_id, chain, network) do update set
           address = excluded.address,
           derivation_path = excluded.derivation_path,
           address_format = excluded.address_format,
           curve = excluded.curve`,
        [
          newId("acct"),
          userId,
          account.chain,
          network,
          account.address,
          account.path,
          account.addressFormat,
          account.curve,
        ],
      );
    }

    await writeAudit({
      userId,
      action: "wallet_provisioned",
      detail: {
        walletId: created.walletId,
        chains: created.accounts.map((a) => a.chain),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Wallet provisioning failed";
    await sql(
      `update wallet_users
       set wallet_status = 'error', wallet_error = $2
       where id = $1`,
      [userId, message],
    );
    await writeAudit({
      userId,
      action: "wallet_provision_failed",
      detail: { error: message },
    });
  }
}
