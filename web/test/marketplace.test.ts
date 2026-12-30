import { Buffer } from "buffer";
import { describe, expect, it } from "vitest";
import { listingState, selectBounties } from "../src/lib/marketplace";
import type { BountyEntry, Bounty } from "../src/lib/stellar";

const base: Bounty = {
  reward: 10_000_000n,
  funded: 30_000_000n,
  budget: 40_000_000n,
  paid: 0n,
  refunded: 0n,
  deadline: BigInt(Math.ceil(Date.now() / 1000) + 3600),
  payouts: 0,
  terms_hash: Buffer.alloc(32),
  requester: "requester",
  evaluator: "evaluator",
  token: "token",
};

describe("marketplace availability", () => {
  it("only lists requests with one funded reward left before their deadline", () => {
    const entries: BountyEntry[] = [
      { id: 1n, bounty: base },
      { id: 2n, bounty: { ...base, funded: 0n } },
      { id: 3n, bounty: { ...base, paid: 30_000_000n } },
      { id: 4n, bounty: { ...base, deadline: 0n } },
      { id: 5n, bounty: { ...base, refunded: 20_000_000n } },
      { id: 6n, note: "Archived" },
    ];
    expect(entries.slice(0, -1).map(({ bounty }) => listingState(bounty!))).toEqual([
      "open", "unfunded", "fully-paid", "expired", "refunded",
    ]);
    expect(selectBounties(entries, { filter: "open", search: "", sort: "newest" }).map(({ id }) => id)).toEqual([1n]);
    expect(listingState(base, Number(base.deadline))).toBe("expired");
  });

  it("keeps unavailable listings in All and searches task names only when the terms match", () => {
    const entries = [{ id: 1n, bounty: base }, { id: 2n, note: "Archived" }];
    expect(selectBounties(entries, { filter: "all", search: "", sort: "newest" }).map(({ id }) => id)).toEqual([2n, 1n]);
    expect(selectBounties(entries, { filter: "all", search: "simulation", sort: "newest", stackHash: "00".repeat(32) })).toEqual([entries[0]]);
    expect(selectBounties(entries, { filter: "all", search: "#2", sort: "newest" })).toEqual([entries[1]]);
  });

  it("sorts precisely and only returns requests belonging to the connected wallet", () => {
    const entries = [
      { id: 2n, bounty: { ...base, reward: 9_007_199_254_740_992n } },
      { id: 1n, bounty: { ...base, reward: 9_007_199_254_740_993n } },
      { id: 3n, bounty: { ...base, requester: "other" } },
    ];
    expect(selectBounties(entries, { filter: "mine", search: "", sort: "reward", address: "requester" }).map(({ id }) => id)).toEqual([1n, 2n]);
    expect(selectBounties(entries, { filter: "mine", search: "", sort: "newest" })).toEqual([]);
  });
});
