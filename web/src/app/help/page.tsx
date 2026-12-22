import { AppShell } from "@/components/layout/AppShell";

export default function HelpPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <h2 className="font-display text-3xl font-semibold text-white">
          Help &amp; Support
        </h2>
        <section className="panel space-y-3 p-5 text-sm leading-relaxed text-slate-300">
          <p>
            Nexus Security Lab is a multichain intelligence platform covering
            Bitcoin, Ethereum, Solana, and Cosmos with separate adapters per
            consensus model.
          </p>
          <p>
            The Atredis archive cites public assessment materials for research.
            Citation does not imply affiliation, endorsement, or partnership.
          </p>
          <p>
            For local development: run <code className="text-cyan-300">npm run dev</code>{" "}
            inside <code className="text-cyan-300">web/</code>. Optional Go
            adapters live under <code className="text-cyan-300">services/adapters</code>.
          </p>
          <p>
            The embedded wallet signs on the Nexus server for Bitcoin, Ethereum,
            Solana, and Cosmos Hub mainnet. Transfers require explicit approval.
            Private keys and seed phrases are never shown. Separate installable
            apps are at <code className="text-cyan-300">/nexus-wallet/ibc</code>,{" "}
            <code className="text-cyan-300">/nexus-wallet/bitcoin</code>,{" "}
            <code className="text-cyan-300">/nexus-wallet/ethereum</code>, and{" "}
            <code className="text-cyan-300">/nexus-wallet/solana</code>. Each app
            uses the same Nexus account. Nexus Fiat is at{" "}
            <code className="text-cyan-300">/nexus-wallet/fiat</code>. A bank
            account is connected only after micro-deposit verification, and the
            fiat balance changes only after the bank rail reports a deposit
            settled. Instant connect signs in to the bank through Stripe.
            Manual micro-deposits are the fallback and are not instant.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
