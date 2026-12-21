import { NextResponse } from "next/server";
import {
  fetchBitcoinSummary,
  fetchCosmosBundle,
  fetchEthereumSummary,
  fetchSolanaSummary,
} from "@/lib/adapters";
import type { ChainId } from "@/lib/adapters/types";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ chain: string }> },
) {
  const { chain } = await context.params;
  const id = chain as ChainId;
  switch (id) {
    case "bitcoin":
      return NextResponse.json(await fetchBitcoinSummary());
    case "ethereum":
      return NextResponse.json(await fetchEthereumSummary());
    case "solana":
      return NextResponse.json(await fetchSolanaSummary());
    case "cosmos":
      return NextResponse.json(await fetchCosmosBundle());
    default:
      return NextResponse.json(
        { available: false, error: "Unknown chain adapter" },
        { status: 404 },
      );
  }
}
