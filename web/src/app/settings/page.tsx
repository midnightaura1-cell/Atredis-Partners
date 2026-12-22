import { AppShell } from "@/components/layout/AppShell";

export default function SettingsPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <h2 className="font-display text-3xl font-semibold text-white">
          Settings
        </h2>
        <section className="panel space-y-3 p-5 text-sm text-slate-300">
          <h3 className="font-display text-lg text-white">Data integrity</h3>
          <ul className="list-disc space-y-2 pl-5">
            <li>Public RPC/REST endpoints only for chain state.</li>
            <li>Unavailable feeds show as unavailable — never fabricated.</li>
            <li>Optional overrides via ETH_RPC_URL, SOLANA_RPC_URL, COSMOS_HUB_REST, OSMOSIS_REST, CELESTIA_REST, INJECTIVE_REST.</li>
            <li>PostgreSQL persists snapshots, the audit archive, public wallet addresses, and encrypted server-side signing material. Private keys are never returned by APIs.</li>
            <li>Wallet reads and transfers use mainnet public RPCs. Cosmos bank and IBC sends require explicit approval and are not marked end-to-end verified.</li>
            <li>Nexus Fiat connects a bank instantly only when STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY are configured. Manual micro-deposits are not instant. A typed amount is never treated as a settled fiat balance.</li>
          </ul>
        </section>
        <section className="panel space-y-3 p-5 text-sm text-slate-300">
          <h3 className="font-display text-lg text-white">API management</h3>
          <p>
            Server routes under <code className="text-cyan-300">/api/*</code>{" "}
            proxy adapter results. Keys for paid providers should be injected as
            environment secrets — never committed.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
