"use client";

import {
  TurnkeyProvider,
  type TurnkeyProviderConfig,
} from "@turnkey/react-wallet-kit";
import { useMemo, useState } from "react";

type KitIds = {
  organizationId: string;
  authProxyConfigId: string;
};

export function Providers({
  ids,
  children,
}: {
  ids: KitIds;
  children: React.ReactNode;
}) {
  const [kitError, setKitError] = useState<string | null>(null);
  const turnkeyConfig: TurnkeyProviderConfig = useMemo(
    () => ({
      organizationId: ids.organizationId,
      authProxyConfigId: ids.authProxyConfigId,
      auth: {
        autoRefreshSession: true,
      },
      ui: {
        darkMode: true,
      },
      walletConfig: {
        features: {
          auth: true,
          connecting: true,
        },
        chains: {
          ethereum: {
            native: true,
          },
          solana: {
            native: true,
          },
        },
      },
    }),
    [ids.authProxyConfigId, ids.organizationId],
  );

  return (
    <TurnkeyProvider
      config={turnkeyConfig}
      callbacks={{
        onError: (error) => {
          console.error("Turnkey error:", error);
          setKitError(error?.message || "Turnkey client error");
        },
      }}
    >
      {kitError ? (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {kitError}
        </div>
      ) : null}
      {children}
    </TurnkeyProvider>
  );
}
