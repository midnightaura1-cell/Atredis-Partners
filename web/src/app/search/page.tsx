import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { NAV_ITEMS } from "@/components/layout/nav";
import { listAuditReports, listResearchNotes } from "@/lib/audits";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const query = q.trim().toLowerCase();
  const [audits, notes] = await Promise.all([
    listAuditReports(),
    listResearchNotes(),
  ]);

  const navHits = !query
    ? []
    : NAV_ITEMS.filter(
        (n) =>
          n.label.toLowerCase().includes(query) ||
          n.href.toLowerCase().includes(query),
      );
  const auditHits = !query
    ? []
    : audits.filter(
        (a) =>
          a.title.toLowerCase().includes(query) ||
          a.subject.toLowerCase().includes(query) ||
          a.ecosystems.some((e) => e.includes(query)),
      );
  const noteHits = !query
    ? []
    : notes.filter(
        (n) =>
          n.title.toLowerCase().includes(query) ||
          n.summary.toLowerCase().includes(query) ||
          n.ecosystem.toLowerCase().includes(query),
      );

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Search across networks
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Search navigation, verified audits, and research notes. Chain tip
            lookups stay on each network dashboard via public RPCs.
          </p>
        </div>
        <form className="panel flex gap-2 p-3">
          <input
            name="q"
            defaultValue={q}
            placeholder="Try: bitcoin, ics-20, solana, audit…"
            className="w-full rounded-lg border border-nexus-border bg-black/40 px-3 py-2 text-sm text-white outline-none ring-blue-500/40 focus:ring"
          />
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Search
          </button>
        </form>

        {!query ? (
          <p className="text-sm text-slate-500">Enter a query to begin.</p>
        ) : (
          <div className="space-y-5">
            <ResultGroup title="Navigation" empty="No nav matches.">
              {navHits.map((n) => (
                <Link key={n.href} href={n.href} className="block text-blue-300">
                  {n.label}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Audits" empty="No audit matches.">
              {auditHits.map((a) => (
                <Link
                  key={a.id}
                  href={`/audits/${a.id}`}
                  className="block text-blue-300"
                >
                  {a.title}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Research" empty="No research matches.">
              {noteHits.map((n) => (
                <div key={n.id} className="text-sm text-slate-300">
                  <span className="text-blue-200">{n.title}</span>
                  <span className="text-slate-500"> · {n.ecosystem}</span>
                </div>
              ))}
            </ResultGroup>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function ResultGroup({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode;
}) {
  const list = Array.isArray(children) ? children : [children];
  const has = list.filter(Boolean).length > 0;
  return (
    <section className="panel p-4">
      <h3 className="font-display text-lg text-white">{title}</h3>
      <div className="mt-3 space-y-2 text-sm">
        {has ? children : <p className="text-slate-500">{empty}</p>}
      </div>
    </section>
  );
}
