import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "nexus-security-lab-web",
    time: new Date().toISOString(),
  });
}
