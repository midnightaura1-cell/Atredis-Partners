import { describe, expect, it } from "vitest";
import { validateAddress } from "./address";
import { formatAtomic, parseDecimalToAtomic } from "./amounts";
import {
  assertWalletNetwork,
  MAINNET_TRANSFERS_ENABLED,
  walletSignerReady,
} from "./config";
import { hashPassword, verifyPassword } from "./crypto";
import { denomHash, validateIbcReceiver } from "./ibc";
import { parseCosmosPayload } from "./cosmos-tx";
import { bitcoinConfirmations } from "./chains/bitcoin";
import {
  meldCheckoutUrl,
  onrampAssetCode,
  onrampProjectId,
  stripeCheckoutUrl,
  stripeRoute,
  stripeSessionMatches,
  widgetPageMatches,
} from "./onramp";

describe("wallet safety rails", () => {
  it("allows mainnet wallet networks and rejects testnets", () => {
    expect(MAINNET_TRANSFERS_ENABLED).toBe(true);
    expect(() => assertWalletNetwork("ethereum", "ethereum-mainnet")).not.toThrow();
    expect(() => assertWalletNetwork("bitcoin", "bitcoin-mainnet")).not.toThrow();
    expect(() => assertWalletNetwork("solana", "solana-mainnet")).not.toThrow();
    expect(() => assertWalletNetwork("cosmos", "cosmoshub-4")).not.toThrow();
    expect(() => assertWalletNetwork("ethereum", "ethereum-sepolia")).toThrow();
    expect(() => assertWalletNetwork("bitcoin", "bitcoin-testnet")).toThrow();
  });

  it("uses the local Nexus signer", () => {
    expect(walletSignerReady()).toBe(true);
  });

  it("does not treat a missing WalletConnect project ID as a fiat fill", () => {
    const previous = process.env.REOWN_PROJECT_ID;
    const previousWc = process.env.WALLETCONNECT_PROJECT_ID;
    delete process.env.REOWN_PROJECT_ID;
    delete process.env.WALLETCONNECT_PROJECT_ID;
    expect(onrampProjectId()).toBe("b56e18d47c72ab683b10814fe9495694");
    process.env.REOWN_PROJECT_ID = "configured-project";
    expect(onrampProjectId()).toBe("configured-project");
    delete process.env.REOWN_PROJECT_ID;
    expect(onrampAssetCode("bitcoin")).toBe("BTC");
    expect(onrampAssetCode("ethereum")).toBe("ETH");
    expect(onrampAssetCode("solana")).toBe("SOL");
    expect(onrampAssetCode("cosmos")).toBe("ATOM");
    expect(stripeRoute("bitcoin")).toEqual({ currency: "btc", network: "bitcoin" });
    expect(stripeRoute("ethereum")).toEqual({ currency: "eth", network: "ethereum" });
    expect(stripeRoute("solana")).toEqual({ currency: "sol", network: "solana" });
    expect(stripeRoute("cosmos")).toBeNull();
    expect(
      stripeCheckoutUrl("https://crypto.link.com?session_hash=abc123"),
    ).toBe("https://crypto.link.com/?session_hash=abc123");
    expect(stripeCheckoutUrl("https://meldcrypto.com?wt=abc123")).toBeNull();
    expect(
      stripeSessionMatches(
        {
          destination_currency: "btc",
          destination_network: "bitcoin",
          source_amount: "25.00",
          wallet_addresses: { bitcoin: "bc1qwly3jv0p0g30z79mslethewd30j5yctk0grrkf" },
        },
        {
          address: "bc1qwly3jv0p0g30z79mslethewd30j5yctk0grrkf",
          currency: "btc",
          network: "bitcoin",
          amount: "25.00",
        },
      ),
    ).toBe(true);
    expect(
      meldCheckoutUrl("https://meldcrypto.com?wt=abc123"),
    ).toBe("https://meldcrypto.com/?wt=abc123");
    expect(meldCheckoutUrl("https://pay.coinbase.com/buy")).toBeNull();
    expect(
      widgetPageMatches(
        'walletAddress\\":\\"bc1qwly3jv0p0g30z79mslethewd30j5yctk0grrkf\\" destinationCurrencyCode\\":\\"BTC\\"',
        "bc1qwly3jv0p0g30z79mslethewd30j5yctk0grrkf",
        "BTC",
      ),
    ).toBe(true);
    expect(
      widgetPageMatches(
        "link is no longer supported",
        "bc1qwly3jv0p0g30z79mslethewd30j5yctk0grrkf",
        "BTC",
      ),
    ).toBe(false);
    if (previous) process.env.REOWN_PROJECT_ID = previous;
    if (previousWc) process.env.WALLETCONNECT_PROJECT_ID = previousWc;
  });

  it("validates chain-specific addresses", () => {
    expect(() =>
      validateAddress("ethereum", "0x0000000000000000000000000000000000000001"),
    ).not.toThrow();
    expect(() => validateAddress("ethereum", "not-an-address")).toThrow();
    expect(() =>
      validateAddress("bitcoin", "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4"),
    ).not.toThrow();
    expect(() =>
      validateAddress("bitcoin", "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx"),
    ).toThrow();
  });

  it("accepts IBC receivers and denom hashes without inventing balances", () => {
    expect(() =>
      validateIbcReceiver("osmo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqmcn030"),
    ).not.toThrow();
    expect(() => validateIbcReceiver("not-an-address")).toThrow();
    expect(
      denomHash(
        "ibc/27394FB092D2ECCD56123C74F36E4C1F926001CEADA9CA97EA622B25F41E5EB2",
      ),
    ).toBe("27394FB092D2ECCD56123C74F36E4C1F926001CEADA9CA97EA622B25F41E5EB2");
    expect(denomHash("uatom")).toBeNull();
  });

  it("parses Cosmos payloads and rejects other chain ids", () => {
    const payload = parseCosmosPayload(
      JSON.stringify({
        kind: "bank",
        chainId: "cosmoshub-4",
        from: "cosmos1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnrql8a",
        to: "cosmos1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnrql8a",
        denom: "uatom",
        amountAtomic: "1",
      }),
    );
    expect(payload.kind).toBe("bank");
    expect(() =>
      parseCosmosPayload(
        JSON.stringify({
          kind: "bank",
          chainId: "theta-testnet-001",
          from: "a",
          to: "b",
          denom: "uatom",
          amountAtomic: "1",
        }),
      ),
    ).toThrow();
  });

  it("treats mempool Bitcoin outputs as unconfirmed and requires confirmation depth", () => {
    expect(bitcoinConfirmations(100, undefined, false)).toBe(0);
    expect(bitcoinConfirmations(100, 100, true)).toBe(1);
    expect(bitcoinConfirmations(105, 100, true)).toBe(6);
    expect(bitcoinConfirmations(104, 100, true)).toBe(5);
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
