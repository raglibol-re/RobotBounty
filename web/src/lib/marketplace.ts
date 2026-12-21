import { config } from "../config";
import { bountyState, remaining, tokenLabel } from "./bounty";
import { fromStroops, toHex } from "./format";
import type { BountyEntry, Bounty } from "./stellar";

export type Filter = "open" | "mine" | "all";
export type Sort = "newest" | "deadline" | "reward";

export function listingState(bounty: Bounty, nowSeconds?: number) {
  const state = bountyState(bounty, nowSeconds);
  if (state !== "open") return state;
  if (bounty.funded === 0n) return "unfunded";
  if (remaining(bounty) < bounty.reward) return "fully-paid";
  return state;
}

export const stateLabel = {
  open: "Open",
  expired: "Expired",
  refunded: "Refunded",
  unfunded: "Awaiting funding",
  "fully-paid": "Budget used",
};

export function amount(value: bigint, bounty: Bounty) {
  const unit = tokenLabel(bounty.token, config.usdcContract);
  return `${fromStroops(value)} ${unit === "test token" && value !== 10_000_000n ? "test tokens" : unit}`;
}

export const stackTitle = "Stack the blue block on the green block";

export function selectBounties(
  entries: BountyEntry[],
  { filter, search, sort, address, stackHash }: {
    filter: Filter;
    search: string;
    sort: Sort;
    address?: string;
    stackHash?: string;
  },
) {
  const query = search.trim().toLowerCase();
  const matches = entries.filter(({ id, bounty }) => {
    if (filter === "open" && (!bounty || listingState(bounty) !== "open")) return false;
    if (filter === "mine" && (!address || bounty?.requester !== address)) return false;
    if (!query) return true;
    const hash = bounty && toHex(bounty.terms_hash);
    const task = hash && hash === stackHash ? `${stackTitle} simulation SO-101` : "custom terms";
    return `bounty #${id} ${task} ${hash ?? ""}`.toLowerCase().includes(query);
  });
  return matches.sort((a, b) => {
    if (sort === "deadline" && a.bounty && b.bounty && a.bounty.deadline !== b.bounty.deadline)
      return a.bounty.deadline < b.bounty.deadline ? -1 : 1;
    if (sort === "reward" && a.bounty && b.bounty && a.bounty.reward !== b.bounty.reward)
      return a.bounty.reward > b.bounty.reward ? -1 : 1;
    if (sort !== "newest" && Boolean(a.bounty) !== Boolean(b.bounty)) return a.bounty ? -1 : 1;
    return a.id > b.id ? -1 : a.id < b.id ? 1 : 0;
  });
}
