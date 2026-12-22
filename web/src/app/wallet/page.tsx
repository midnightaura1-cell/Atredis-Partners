import { AppShell } from "@/components/layout/AppShell";
import { WalletKitGate } from "@/components/wallet/WalletKitGate";

export default function WalletPage() {
  return (
    <AppShell
      alertNote="Wallet operations use mainnet. Transfers still require explicit approval. Cosmos sends stay disabled until signing is verified."
    >
      <WalletKitGate />
    </AppShell>
  );
}
