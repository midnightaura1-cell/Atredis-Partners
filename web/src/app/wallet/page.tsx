import { AppShell } from "@/components/layout/AppShell";
import { WalletApp } from "@/components/wallet/WalletApp";

export default function WalletPage() {
  return (
    <AppShell
      alertNote="Wallet operations use testnet only. Mainnet transfers remain disabled."
    >
      <WalletApp />
    </AppShell>
  );
}
