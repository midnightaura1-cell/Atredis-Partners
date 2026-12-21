import { NextResponse } from "next/server";
import { buildOverview } from "@/lib/adapters";
import { listAuditReports } from "@/lib/audits";

export const dynamic = "force-dynamic";

export async function GET() {
  const [overview, audits] = await Promise.all([
    buildOverview(),
    listAuditReports(),
  ]);
  return NextResponse.json(
    { overview, audits },
    {
      headers: {
        "Cache-Control": "private, max-age=15, stale-while-revalidate=45",
      },
    },
  );
}
