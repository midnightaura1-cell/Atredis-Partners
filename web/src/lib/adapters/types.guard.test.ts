import { describe, expect, it } from "vitest";
import type { AdapterResult, BitcoinSummary } from "./types";

describe("adapter result contract", () => {
  it("marks unavailable results without inventing data", () => {
    const failed: AdapterResult<BitcoinSummary> = {
      available: false,
      chainId: "bitcoin",
      source: "https://blockstream.info/api",
      fetchedAt: new Date().toISOString(),
      consensusModel: "proof-of-work-utxo",
      error: "HTTP 503",
    };
    expect(failed.available).toBe(false);
    expect(failed.data).toBeUndefined();
    expect(failed.error).toBeTruthy();
  });
});
