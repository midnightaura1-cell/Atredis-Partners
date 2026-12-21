import { sql } from "./db";

export type AuditReport = {
  id: string;
  title: string;
  publisher: string;
  subject: string;
  published_on: string;
  version: string | null;
  finding_count: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  info_count: number;
  key_conclusion: string;
  verified: boolean;
  source_note: string;
  ecosystems: string[];
};

const FALLBACK_ICS20: AuditReport = {
  id: "atredis-ics20-v2-2024-09",
  title:
    "Interchain ICS20 v2 New Features Assessment — Security Assessment Report",
  publisher: "Atredis Partners",
  subject:
    "ICS-20 v2 (ics20-2) features in ibc-go: multi-denomination transfers, path forwarding, protobuf encoding",
  published_on: "2024-09-13",
  version: "1.0",
  finding_count: 0,
  critical_count: 0,
  high_count: 0,
  medium_count: 0,
  low_count: 0,
  info_count: 0,
  key_conclusion:
    "Atredis did not identify any security issues in the ICS-20 v2 implementation in ibc-go. Features were well-designed and implemented; documentation and test coverage were comprehensive.",
  verified: true,
  source_note:
    "Sourced from the publicly shared assessment report prepared for the Interchain Foundation (September 13, 2024, v1.0). Nexus Security Lab is an independent research platform and is not affiliated with, endorsed by, or partnered with Atredis Partners.",
  ecosystems: ["cosmos", "ibc", "ics-20"],
};

export async function listAuditReports(): Promise<AuditReport[]> {
  try {
    const rows = await sql<AuditReport>(
      `select id, title, publisher, subject, published_on::text, version,
              finding_count, critical_count, high_count, medium_count, low_count, info_count,
              key_conclusion, verified, source_note, ecosystems
       from audit_reports
       order by published_on desc`,
    );
    if (rows.length > 0) return rows;
  } catch {
    // DB may be unavailable during early boot; fall back to verified seed only.
  }
  return [FALLBACK_ICS20];
}

export async function getAuditReport(id: string): Promise<AuditReport | null> {
  try {
    const rows = await sql<AuditReport>(
      `select id, title, publisher, subject, published_on::text, version,
              finding_count, critical_count, high_count, medium_count, low_count, info_count,
              key_conclusion, verified, source_note, ecosystems
       from audit_reports where id = $1`,
      [id],
    );
    if (rows[0]) return rows[0];
  } catch {
    // fall through
  }
  return FALLBACK_ICS20.id === id ? FALLBACK_ICS20 : null;
}

export async function listResearchNotes() {
  try {
    return await sql<{
      id: string;
      title: string;
      ecosystem: string;
      summary: string;
      status: string;
    }>(
      `select id, title, ecosystem, summary, status from research_notes order by ecosystem, title`,
    );
  } catch {
    return [];
  }
}
