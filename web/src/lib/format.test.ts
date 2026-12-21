import { describe, expect, it } from "vitest";
import { formatPct, formatUsd, shortHash } from "./format";

describe("format helpers", () => {
  it("formats usd and leaves null as em dash", () => {
    expect(formatUsd(null)).toBe("—");
    expect(formatUsd(1000)).toContain("1,000");
  });

  it("formats percent with sign", () => {
    expect(formatPct(1.25)).toBe("+1.25%");
    expect(formatPct(-2)).toBe("-2.00%");
    expect(formatPct(null)).toBe("—");
  });

  it("shortens hashes", () => {
    expect(shortHash("abcdefghijklmnop", 4)).toBe("abcd…mnop");
    expect(shortHash(undefined)).toBe("—");
  });
});
