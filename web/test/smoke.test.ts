// Runs the app's own Stellar and evaluator code against testnet and a running evaluator.
//   SMOKE_EVALUATOR_URL=http://127.0.0.1:8787 npx vitest run test/smoke.test.ts
import { describe, expect, it } from "vitest";
import { bountyEvents, getBounty, getPayout, listBounties } from "../src/lib/stellar";
import { evaluatorHealth, submitDemonstration } from "../src/lib/evaluator";
import { STACKING, termsHash } from "../src/lib/terms";

const evaluator = process.env.SMOKE_EVALUATOR_URL;

describe.skipIf(!evaluator)("smoke test against testnet", () => {
  it("talks to the evaluator", async () => {
    const health = await evaluatorHealth(evaluator);
    expect(health.ok).toBe(true);
    expect(health.terms_hash).toBe(await termsHash(STACKING.document));
  });

  it("gets a clear rejection for an invalid upload", async () => {
    const file = new Blob(['{"not":"a demonstration"}\n']);
    const health = await evaluatorHealth(evaluator);
    const result = await submitDemonstration(file, 0n, health.evaluator, evaluator);
    expect(result.status).toBe("rejected");
    expect(result.reason).toBeTruthy();
  });

  it("lists bounties and reads their state", { timeout: 60_000 }, async () => {
    const bounties = await listBounties();
    expect(bounties.length).toBeGreaterThan(0);
    expect(bounties.map((b) => b.id)).toEqual(bounties.map((_, i) => BigInt(i)));
    const last = bounties[bounties.length - 1];
    const bounty = await getBounty(last.id);
    expect(bounty.budget).toBeGreaterThan(0n);
    await expect(getBounty(last.id + 1n)).rejects.toThrow("This bounty does not exist.");
  });

  it("looks up payouts and events", { timeout: 60_000 }, async () => {
    expect(await getPayout(0n, new Uint8Array(32))).toBeUndefined();
    const events = await bountyEvents(0n);
    expect(Array.isArray(events)).toBe(true);
  });
});
