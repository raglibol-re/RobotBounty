export type Method = "create_bounty" | "fund" | "release" | "refund" | "get_bounty" | "get_payout";

// Error codes of contracts/bounty/src/lib.rs.
const BOUNTY: Record<number, string> = {
  1: "The reward must be greater than zero.",
  2: "The budget must be at least one reward.",
  3: "The deadline must be in the future.",
  4: "This bounty does not exist.",
  5: "The amount must be greater than zero.",
  6: "This would fund more than the bounty's budget.",
  7: "The bounty deadline has passed.",
  8: "Refunds open only after the deadline.",
  9: "This submission was already paid.",
  10: "The bounty budget is used up.",
  11: "The bounty is not funded enough to pay another reward.",
  12: "Nothing is left to refund.",
  13: "This contract only accepts its own USDC token.",
};

// Which bounty errors each function can raise. Other codes come from the token contract.
const RAISES: Record<Method, number[]> = {
  create_bounty: [1, 2, 3, 13],
  fund: [4, 5, 6, 7],
  release: [4, 7, 9, 10, 11],
  refund: [4, 8, 12],
  get_bounty: [4],
  get_payout: [],
};

// Error codes of the Stellar Asset Contract (the USDC token).
const TOKEN: Record<number, string> = {
  10: "The USDC balance is too low for this transaction.",
  13: "The account has no USDC trustline. Add one in your wallet first.",
  6: "The account does not exist on testnet. Fund it with Friendbot first.",
};

export function contractErrorCode(error: unknown): number | null {
  const match = String(errorText(error)).match(/Error\(Contract, #(\d+)\)/);
  return match ? Number(match[1]) : null;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error && "message" in error) return String(error.message);
  return String(error);
}

export function friendlyError(error: unknown, method: Method): string {
  const text = errorText(error);
  const code = contractErrorCode(text);
  if (code !== null) {
    if (RAISES[method].includes(code)) return BOUNTY[code];
    if (TOKEN[code]) return TOKEN[code];
    return `The contract rejected the transaction (error ${code}).`;
  }
  if (/Error\(Auth|require_auth|InvalidAction/i.test(text))
    return "This wallet is not allowed to do that. Only the bounty's requester can fund or refund it.";
  if (/declined|rejected by the user|user rejected/i.test(text)) return "You declined the request in your wallet.";
  if (/txBad_?Auth/i.test(text))
    return "The wallet signed with a different account or network. Select the connected account on testnet, or connect again.";
  if (/account not found|Account not found/i.test(text))
    return "This account does not exist on testnet yet. Fund it with Friendbot first.";
  if (/Failed to fetch|NetworkError|ECONN/i.test(text)) return "Could not reach the Stellar RPC server. Try again.";
  return text.length > 300 ? text.slice(0, 300) + "…" : text;
}
