import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { listAuditReports } from "@/lib/audits";

export const dynamic = "force-dynamic";

export default async function SecurityPage() {
  const audits = await listAuditReports();
  const totals = audits.reduce(
    (acc, a) =>
      a.verified
        ? {
            critical: acc.critical + a.critical_count,
            high: acc.high + a.high_count,
            medium: acc.medium + a.medium_count,
            low: acc.low + a.low_count,
            reports: acc.reports + 1,
          }
        : acc,
    { critical: 0, high: 0, medium: 0, low: 0, reports: 0 },
  );

  return (
    <AppShell alertCounts={totals}>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Vulnerability Management
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Alert totals are derived only from verified audit archive entries.
            Open issues are not invented for dashboard aesthetics.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ["Critical", totals.critical, "text-red-400"],
              ["High", totals.high, "text-orange-400"],
              ["Medium", totals.medium, "text-amber-300"],
              ["Low", totals.low, "text-slate-300"],
            ] as const
          ).map(([label, value, tone]) => (
            <div key={label} className="panel p-4">
              <div className="text-xs uppercase text-slate-500">{label}</div>
              <div className={`metric mt-2 text-3xl ${tone}`}>{value}</div>
            </div>
          ))}
        </div>

        <section className="panel p-5">
          <h3 className="font-display text-lg text-white">
            Verified sources ({totals.reports})
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {audits
              .filter((a) => a.verified)
              .map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/audits/${a.id}`}
                    className="text-blue-300 hover:text-blue-200"
                  >
                    {a.title}
                  </Link>
                  <span className="text-slate-500">
                    {" "}
                    · {a.finding_count} findings
                  </span>
                </li>
              ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
