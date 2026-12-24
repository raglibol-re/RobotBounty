import { describe, expect, it } from "vitest";
import { contractErrorCode, friendlyError } from "../src/lib/errors";

const host = (code: number) => `HostError: Error(Contract, #${code})\nEvent log (newest first): ...`;

describe("error mapping", () => {
  it("maps bounty contract errors per function", () => {
    expect(friendlyError(host(9), "release")).toBe("This submission was already paid.");
    expect(friendlyError(host(8), "refund")).toBe("Refunds open only after the deadline.");
    expect(friendlyError(host(12), "refund")).toBe("Nothing is left to refund.");
    expect(friendlyError(host(6), "fund")).toBe("This would fund more than the bounty's budget.");
    expect(friendlyError(host(7), "fund")).toBe("The bounty deadline has passed.");
    expect(friendlyError(host(3), "create_bounty")).toBe("The deadline must be in the future.");
    expect(friendlyError(host(11), "release")).toMatch(/not funded enough/);
  });

  it("maps token errors that share a number with bounty errors", () => {
    expect(friendlyError(host(10), "fund")).toMatch(/USDC balance is too low/);
    expect(friendlyError(host(10), "release")).toBe("The bounty budget is used up.");
    expect(friendlyError(host(13), "create_bounty")).toMatch(/only accepts its own USDC/);
    expect(friendlyError(host(13), "fund")).toMatch(/no USDC trustline/);
  });

  it("explains missing authorization and wallet refusals", () => {
    expect(friendlyError("HostError: Error(Auth, InvalidAction)", "refund")).toMatch(/not allowed/);
    expect(friendlyError(new Error("User declined access"), "fund")).toBe("You declined the request in your wallet.");
  });

  it("extracts the code and falls back to the raw text", () => {
    expect(contractErrorCode(host(4))).toBe(4);
    expect(contractErrorCode("something else")).toBeNull();
    expect(friendlyError(host(99), "fund")).toMatch(/error 99/);
    expect(friendlyError("plain failure", "fund")).toBe("plain failure");
  });
});
