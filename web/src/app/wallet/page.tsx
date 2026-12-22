import { AppShell } from "@/components/layout/AppShell";
import { WalletApp } from "@/components/wallet/WalletApp";

export default function WalletPage() {
  return (
    <AppShell alertNote="Wallet operations use mainnet. Transfers still require explicit approval. Private keys stay on the Nexus server and are never shown.">
      <WalletApp />
    </AppShell>
  );
}
