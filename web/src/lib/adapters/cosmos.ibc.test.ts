import { describe, expect, it } from "vitest";
import { ibcClientCountFromResponse } from "./cosmos";

describe("IBC client count", () => {
  it("uses a positive pagination total", () => {
    expect(
      ibcClientCountFromResponse({
        pagination: { total: "1527" },
        client_states: [{}],
      }),
    ).toBe(1527);
  });

  it("does not treat a missing count_total zero as a real empty set", () => {
    expect(
      ibcClientCountFromResponse({
        pagination: { total: "0" },
        client_states: [{}, {}],
      }),
    ).toBe(2);
  });

  it("returns unavailable when the page is incomplete and total is missing", () => {
    expect(
      ibcClientCountFromResponse({
        pagination: { total: "0", next_key: "abc" },
        client_states: [{}],
      }),
    ).toBeNull();
  });
});
