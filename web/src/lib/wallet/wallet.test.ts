import { describe, expect, it } from "vitest";
import { validateAddress } from "./address";
import { formatAtomic, parseDecimalToAtomic } from "./amounts";
import {
  assertTestnetOnly,
  MAINNET_TRANSFERS_ENABLED,
  turnkeyConfigured,
} from "./config";
import { hashPassword, verifyPassword } from "./crypto";

describe("wallet safety rails", () => {
  it("keeps mainnet transfers disabled", () => {
    expect(MAINNET_TRANSFERS_ENABLED).toBe(false);
    expect(() => assertTestnetOnly("ethereum", "ethereum-sepolia")).not.toThrow();
    expect(() => assertTestnetOnly("ethereum", "ethereum-mainnet")).toThrow();
  });

  it("does not invent Turnkey configuration", () => {
    // Without secrets in the test environment, provider stays unconfigured.
    if (
      !process.env.TURNKEY_ORGANIZATION_ID &&
      !process.env.TURNKEY_API_PUBLIC_KEY &&
      !process.env.TURNKEY_API_PRIVATE_KEY
    ) {
      expect(turnkeyConfigured()).toBe(false);
    }
  });

  it("validates chain-specific addresses", () => {
    expect(() =>
      validateAddress("ethereum", "0x0000000000000000000000000000000000000001"),
    ).not.toThrow();
    expect(() => validateAddress("ethereum", "not-an-address")).toThrow();
    expect(() =>
      validateAddress("bitcoin", "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx"),
    ).not.toThrow();
    expect(() =>
      validateAddress("bitcoin", "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"),
    ).toThrow();
  });

  it("parses amounts without floating point drift for display", () => {
    expect(parseDecimalToAtomic("1.5", 8)).toBe(150000000n);
    expect(formatAtomic(150000000n, 8)).toBe("1.5");
  });

  it("hashes passwords with scrypt", async () => {
    const hashed = await hashPassword("correct-horse-battery");
    expect(hashed.startsWith("scrypt:")).toBe(true);
    expect(await verifyPassword("correct-horse-battery", hashed)).toBe(true);
    expect(await verifyPassword("wrong-password", hashed)).toBe(false);
  });
});
