import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import type { ChainId } from "@/lib/adapters/types";

type Metric = { label: string; value: string };

export function NetworkPage({
  chainId,
  title,
  subtitle,
  consensus,
  available,
  source,
  error,
  metrics,
  sections,
}: {
  chainId: ChainId;
  title: string;
  subtitle: string;
  consensus: string;
  available: boolean;
  source: string;
  error?: string;
  metrics: Metric[];
  sections: Array<{ title: string; body: React.ReactNode }>;
}) {
  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-[0.18em] text-slate-500">
              Network Dashboard · {chainId}
            </div>
            <h2 className="mt-1 font-display text-3xl font-semibold text-white">
              {title}
            </h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-400">{subtitle}</p>
          </div>
          <div className="rounded-xl border border-nexus-border bg-black/30 px-4 py-3 text-sm">
            <div
              className={`font-medium uppercase ${
                available ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {available ? "Verified feed online" : "Feed unavailable"}
            </div>
            <div className="mt-1 max-w-xs truncate text-xs text-slate-500">
              Source: {source}
            </div>
          </div>
        </div>

        <div className="panel p-4 text-sm text-slate-300">
          <span className="text-slate-500">Consensus / verification model:</span>{" "}
          {consensus}
        </div>

        {error ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label} className="panel p-4">
              <div className="text-xs uppercase tracking-wide text-slate-500">
                {m.label}
              </div>
              <div className="metric mt-2 break-all text-xl text-white">
                {m.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {sections.map((s) => (
            <section key={s.title} className="panel p-5">
              <h3 className="font-display text-lg text-white">{s.title}</h3>
              <div className="mt-3 text-sm leading-relaxed text-slate-300">
                {s.body}
              </div>
            </section>
          ))}
        </div>

        <Link href="/" className="inline-block text-sm text-blue-300">
          ← Back to multichain overview
        </Link>
      </div>
    </AppShell>
  );
}
