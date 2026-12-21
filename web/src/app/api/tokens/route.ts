import { NextResponse } from "next/server";
import { fetchMarketQuotes } from "@/lib/markets";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await fetchMarketQuotes());
}
