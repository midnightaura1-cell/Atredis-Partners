import { describe, expect, it } from "vitest";
import {
  accountNumberValid,
  descriptorCodeValid,
  formatCents,
  parseMicrodepositCents,
  parseUsdToCents,
  routingNumberValid,
} from "./fiat";
import { fiatRailReady, instantBankReady, stripePublishableKey, stripeSecretKey } from "./fiat-rail";

describe("nexus fiat rails", () => {
  it("accepts a routing number only when the ABA checksum matches", () => {
    expect(routingNumberValid("021000021")).toBe(true);
    expect(routingNumberValid("110000000")).toBe(true);
    expect(routingNumberValid("021000022")).toBe(false);
    expect(routingNumberValid("123")).toBe(false);
  });

  it("rejects account numbers that are not bank digits", () => {
    expect(accountNumberValid("1234")).toBe(true);
    expect(accountNumberValid("12ab")).toBe(false);
    expect(accountNumberValid("123")).toBe(false);
  });

  it("parses USD without treating a typed amount as a settled balance", () => {
    expect(parseUsdToCents("25")).toBe(2500);
    expect(parseUsdToCents("25.5")).toBe(2550);
    expect(formatCents(0)).toBe("0.00");
    expect(() => parseUsdToCents("0")).toThrow();
    expect(parseMicrodepositCents("0.32")).toBe(32);
    expect(() => parseMicrodepositCents("1.00")).toThrow();
    expect(descriptorCodeValid("SM11AA")).toBe(true);
    expect(descriptorCodeValid("ACCTVERIFY")).toBe(false);
  });

  it("keeps the bank rail closed when no Stripe secret is configured", () => {
    const previous = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    expect(stripeSecretKey()).toBe("");
    expect(fiatRailReady()).toBe(false);
    process.env.STRIPE_SECRET_KEY = "pk_test_not_a_secret";
    expect(fiatRailReady()).toBe(false);
    if (previous === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previous;
  });

  it("keeps instant bank connect closed without both Stripe keys", () => {
    const previousSecret = process.env.STRIPE_SECRET_KEY;
    const previousPublishable = process.env.STRIPE_PUBLISHABLE_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    expect(instantBankReady()).toBe(false);
    process.env.STRIPE_SECRET_KEY = "sk_test_example";
    process.env.STRIPE_PUBLISHABLE_KEY = "sk_test_not_publishable";
    expect(stripePublishableKey()).toBe("");
    expect(instantBankReady()).toBe(false);
    process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_example";
    expect(instantBankReady()).toBe(true);
    if (previousSecret === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousSecret;
    if (previousPublishable === undefined) delete process.env.STRIPE_PUBLISHABLE_KEY;
    else process.env.STRIPE_PUBLISHABLE_KEY = previousPublishable;
  });
});
