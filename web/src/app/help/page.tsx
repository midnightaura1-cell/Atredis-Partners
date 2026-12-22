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
            The embedded wallet uses Turnkey MPC on Bitcoin, Ethereum, Solana,
            and Cosmos Hub mainnet. Transfers require explicit approval. Cosmos
            sends stay disabled until signing is verified. Seed phrases are never
            shown.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
