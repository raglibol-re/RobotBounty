import type { Bounty } from "./stellar";

export type BountyState = "open" | "expired" | "refunded";

export function bountyState(bounty: Bounty, nowSeconds = Date.now() / 1000): BountyState {
  if (bounty.refunded > 0n) return "refunded";
  if (nowSeconds >= Number(bounty.deadline)) return "expired";
  return "open";
}

export const remaining = (bounty: Bounty) => bounty.funded - bounty.paid - bounty.refunded;

export const canRefund = (bounty: Bounty, nowSeconds = Date.now() / 1000) =>
  nowSeconds >= Number(bounty.deadline) && remaining(bounty) > 0n;

// fund() only accepts amounts up to the budget, and only before the deadline.
export const fundable = (bounty: Bounty) => bounty.budget - bounty.funded;

// Bounties created by the scripted demos use their own test asset instead of Circle's USDC.
export const tokenLabel = (token: string, usdcContract: string) => (token === usdcContract ? "USDC" : "test token");
