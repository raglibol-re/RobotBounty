import { describe, expect, it } from "vitest";
import { fromHex, fromStroops, toHex, toStroops } from "../src/lib/format";
import { bountyState, canRefund, remaining } from "../src/lib/bounty";
import type { Bounty } from "../src/lib/stellar";

describe("amounts", () => {
  it("converts between USDC and stroops", () => {
    expect(toStroops("10")).toBe(100_000_000n);
    expect(toStroops("2.5")).toBe(25_000_000n);
    expect(toStroops("0.0000001")).toBe(1n);
    expect(fromStroops(25_000_000n)).toBe("2.5");
    expect(fromStroops(0n)).toBe("0");
    expect(() => toStroops("1.00000001")).toThrow();
    expect(() => toStroops("-1")).toThrow();
  });

  it("round-trips hex hashes", () => {
    const hex = "ab".repeat(32);
    expect(toHex(fromHex(hex))).toBe(hex);
    expect(() => fromHex("abc")).toThrow();
  });
});

describe("bounty state", () => {
  const base = {
    reward: 10n, budget: 30n, funded: 30n, paid: 10n, refunded: 0n, payouts: 1, deadline: 1000n,
  } as Bounty;

  it("is open before the deadline and expired after it", () => {
    expect(bountyState(base, 999)).toBe("open");
    expect(bountyState(base, 1000)).toBe("expired");
    expect(bountyState({ ...base, refunded: 20n }, 2000)).toBe("refunded");
  });

  it("allows a refund only after the deadline with budget left", () => {
    expect(remaining(base)).toBe(20n);
    expect(canRefund(base, 999)).toBe(false);
    expect(canRefund(base, 1000)).toBe(true);
    expect(canRefund({ ...base, refunded: 20n }, 2000)).toBe(false);
  });
});
