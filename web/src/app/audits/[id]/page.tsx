import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getAuditReport } from "@/lib/audits";

export const dynamic = "force-dynamic";

export default async function AuditDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const report = await getAuditReport(id);
  if (!report) notFound();

  return (
    <AppShell
      alertCounts={{
        critical: report.critical_count,
        high: report.high_count,
        medium: report.medium_count,
        low: report.low_count,
      }}
      alertNote="Counts copied from the verified source report findings overview."
    >
      <article className="mx-auto max-w-4xl space-y-6">
        <div>
          <Link href="/audits" className="text-sm text-blue-300">
            ← Archive
          </Link>
          <h2 className="mt-3 font-display text-3xl font-semibold text-white">
            {report.title}
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            {report.publisher} · Published {report.published_on}
            {report.version ? ` · Version ${report.version}` : ""}
          </p>
        </div>

        <div className="panel border-emerald-500/20 p-4 text-sm text-emerald-200">
          {report.verified
            ? "Verified audit findings (from source report)."
            : "Unverified material."}{" "}
          Nexus Security Lab cites this work independently and does not claim
          Atredis partnership or endorsement.
        </div>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">Subject</h3>
          <p className="mt-2 text-sm text-slate-300">{report.subject}</p>
        </section>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">Key conclusion</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {report.key_conclusion}
          </p>
        </section>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">
            Findings overview
          </h3>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Total", report.finding_count],
              ["Critical", report.critical_count],
              ["High", report.high_count],
              ["Medium", report.medium_count],
              ["Low", report.low_count],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-lg border border-nexus-border bg-black/20 p-3 text-center"
              >
                <div className="metric text-2xl text-white">{value}</div>
                <div className="mt-1 text-[11px] uppercase tracking-wide text-slate-500">
                  {label}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            For the ICS20 v2 assessment, the source report states Atredis did
            not identify any findings (0 across all severities).
          </p>
        </section>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">Source note</h3>
          <p className="mt-2 text-sm text-slate-300">{report.source_note}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {report.ecosystems.map((eco) => (
              <span
                key={eco}
                className="rounded-full border border-nexus-border px-2 py-0.5 text-xs text-slate-400"
              >
                {eco}
              </span>
            ))}
          </div>
        </section>
      </article>
    </AppShell>
  );
}
