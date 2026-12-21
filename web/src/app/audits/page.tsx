import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { listAuditReports } from "@/lib/audits";

export const dynamic = "force-dynamic";

export default async function AuditsPage() {
  const audits = await listAuditReports();
  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Atredis Reports Archive
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Public assessment materials cited for research.{" "}
            <strong className="font-medium text-slate-200">
              Nexus Security Lab is not affiliated with, endorsed by, or
              partnered with Atredis Partners.
            </strong>{" "}
            Only verified finding counts from the source report are shown.
          </p>
        </div>
        <div className="space-y-4">
          {audits.map((a) => (
            <article key={a.id} className="panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/audits/${a.id}`}
                    className="font-display text-xl text-blue-200 hover:text-blue-100"
                  >
                    {a.title}
                  </Link>
                  <div className="mt-1 text-sm text-slate-400">
                    {a.publisher} · {a.published_on}
                    {a.version ? ` · v${a.version}` : ""}
                  </div>
                </div>
                {a.verified ? (
                  <span className="rounded bg-emerald-500/15 px-2 py-1 text-[11px] uppercase tracking-wide text-emerald-300">
                    Verified findings
                  </span>
                ) : (
                  <span className="rounded bg-amber-500/15 px-2 py-1 text-[11px] uppercase tracking-wide text-amber-300">
                    Unverified
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm text-slate-300">{a.subject}</p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-400">
                <span>Findings: {a.finding_count}</span>
                <span>Critical: {a.critical_count}</span>
                <span>High: {a.high_count}</span>
                <span>Medium: {a.medium_count}</span>
                <span>Low: {a.low_count}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
