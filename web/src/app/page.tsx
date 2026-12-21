import { AppShell } from "@/components/layout/AppShell";
import { OverviewDashboard } from "@/components/dashboard/OverviewDashboard";
import { buildOverview } from "@/lib/adapters";
import { listAuditReports } from "@/lib/audits";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [overview, audits] = await Promise.all([
    buildOverview(),
    listAuditReports(),
  ]);

  const alertCounts = audits.reduce(
    (acc, a) =>
      a.verified
        ? {
            critical: acc.critical + a.critical_count,
            high: acc.high + a.high_count,
            medium: acc.medium + a.medium_count,
            low: acc.low + a.low_count,
          }
        : acc,
    { critical: 0, high: 0, medium: 0, low: 0 },
  );

  return (
    <AppShell
      alertCounts={alertCounts}
      alertNote="Alert totals are summed from verified audit archive findings only (no fabricated alerts)."
    >
      <OverviewDashboard overview={overview} audits={audits} />
    </AppShell>
  );
}
