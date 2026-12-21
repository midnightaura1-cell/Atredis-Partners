import { NextResponse } from "next/server";
import { listAuditReports } from "@/lib/audits";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ reports: await listAuditReports() });
}
