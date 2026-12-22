import Link from "next/link";
import { WALLET_APPS } from "@/lib/wallet/apps";

export function WalletAppLauncher() {
  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <header className="flex items-center justify-between border-b border-nexus-border bg-[#0a1220] px-4 py-3">
        <div>
          <div className="font-display text-sm font-semibold text-white">Nexus Wallet Apps</div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
            Connected to Nexus Security Lab
          </div>
        </div>
        <Link href="/" className="text-xs text-cyan-300">
          Nexus
        </Link>
      </header>
      <main className="mx-auto grid max-w-md gap-3 p-4">
        <p className="text-sm text-slate-400">
          Each token has its own wallet app. Open one to install it separately. All apps use the same Nexus account.
        </p>
        <Link
          href="/nexus-wallet/fiat"
          className="panel flex items-center justify-between p-4 text-white"
        >
          <span>
            <span className="block font-display text-lg">Fiat</span>
            <span className="text-xs text-slate-400">
              Connect a bank, deposit fiat, and review crypto buys from that balance
            </span>
          </span>
          <span className="text-xs text-cyan-300">Open</span>
        </Link>
        {WALLET_APPS.map((app) => (
          <Link
            key={app.slug}
            href={app.href}
            className="panel flex items-center justify-between p-4 text-white"
          >
            <span>
              <span className="block font-display text-lg">{app.shortName}</span>
              <span className="text-xs text-slate-400">{app.description}</span>
            </span>
            <span className="text-xs text-cyan-300">Open</span>
          </Link>
        ))}
      </main>
    </div>
  );
}
