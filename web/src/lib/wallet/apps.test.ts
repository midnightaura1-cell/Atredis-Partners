import { describe, expect, it } from "vitest";
import { WALLET_APPS, walletAppBySlug } from "./apps";

describe("separate token wallet apps", () => {
  it("gives IBC, Bitcoin, Ethereum, and Solana their own app routes", () => {
    expect(WALLET_APPS.map((app) => app.href)).toEqual([
      "/nexus-wallet/ibc",
      "/nexus-wallet/bitcoin",
      "/nexus-wallet/ethereum",
      "/nexus-wallet/solana",
    ]);
    expect(walletAppBySlug("ibc")?.chain).toBe("cosmos");
    expect(walletAppBySlug("bitcoin")?.manifest).toBe("/nexus-wallet-bitcoin.webmanifest");
  });
});
