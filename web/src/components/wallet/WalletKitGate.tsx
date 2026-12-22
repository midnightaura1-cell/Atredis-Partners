"use client";

import { useEffect, useState } from "react";
import { Providers } from "@/app/providers";
import { TurnkeyKitWallet } from "@/components/wallet/TurnkeyKitWallet";
import { WalletApp } from "@/components/wallet/WalletApp";

type KitConfig = {
  kitReady: boolean;
  organizationId: string | null;
  authProxyConfigId: string | null;
  missing: string[];
};

export function WalletKitGate() {
  const [config, setConfig] = useState<KitConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/wallet/turnkey-config", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as KitConfig & { ok?: boolean };
        if (!res.ok) throw new Error("Unable to load Turnkey kit config");
        setConfig(json);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Config unavailable");
      });
  }, []);

  if (error) {
    return <p className="text-sm text-amber-300">{error}</p>;
  }
  if (!config) {
    return <p className="text-sm text-slate-400">Loading wallet…</p>;
  }

  if (
    config.kitReady &&
    config.organizationId &&
    config.authProxyConfigId
  ) {
    return (
      <Providers
        ids={{
          organizationId: config.organizationId,
          authProxyConfigId: config.authProxyConfigId,
        }}
      >
        <TurnkeyKitWallet />
      </Providers>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
        Turnkey Embedded Wallet Kit needs TURNKEY_ORGANIZATION_ID and
        TURNKEY_AUTH_PROXY_CONFIG_ID. Enable Auth Proxy in the Turnkey Dashboard
        under Embedded Wallets → Configuration, then save the Auth Proxy config
        ID. Until those public IDs are available, the existing fail-closed server
        wallet stays in place and addresses are never invented.
        {config.missing.length > 0
          ? ` Missing: ${config.missing.join(", ")}.`
          : null}
      </div>
      <WalletApp />
    </div>
  );
}
