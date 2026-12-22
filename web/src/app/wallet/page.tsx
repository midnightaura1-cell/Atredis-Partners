import { AppShell } from "@/components/layout/AppShell";
import { WalletKitGate } from "@/components/wallet/WalletKitGate";

export default function WalletPage() {
  return (
    <AppShell
      alertNote="Wallet operations use testnet only. Mainnet transfers remain disabled."
    >
      <WalletKitGate />
    </AppShell>
  );
}
