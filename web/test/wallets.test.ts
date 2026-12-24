import { beforeEach, describe, expect, it, vi } from "vitest";
import { friendlyError } from "../src/lib/errors";

const address = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const testnet = "Test SDF Network ; September 2015";

function fakeStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

// Rabet and Hana are plain window objects, so they can be faked without a browser extension.
async function setup(wallets: object = {}) {
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {}, postMessage() {}, fetch, ...wallets });
  vi.resetModules();
  return import("../src/lib/wallets");
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("localStorage", fakeStorage());
});

describe("wallet selection", () => {
  it("lists every wallet and marks the ones that can be used", async () => {
    const wallets = await setup({ rabet: {} });
    const available = Object.fromEntries((await wallets.listWallets()).map((w) => [w.id, w.available]));
    expect(available).toEqual({ varial: false, xbull: true, albedo: true, rabet: true, hana: false });
  });

  it("signs with the selected wallet, for testnet and the connected account", async () => {
    const signTransaction = vi.fn(async () => "signed");
    const wallets = await setup({ hanaWallet: { stellar: { getPublicKey: async () => address, signTransaction } } });
    await expect(wallets.signWithWallet("xdr")).rejects.toThrow("Connect a wallet first.");
    wallets.setSession(await wallets.requestAccount("hana"));
    expect((await wallets.signWithWallet("xdr")).signedTxXdr).toBe("signed");
    expect(signTransaction).toHaveBeenCalledWith({ xdr: "xdr", accountToSign: address, networkPassphrase: testnet });
  });

  it("remembers the connection after a reload until disconnect", async () => {
    (await setup()).setSession({ walletId: "albedo", address });
    const reloaded = await setup();
    expect(reloaded.currentSession()).toEqual({ walletId: "albedo", address });
    reloaded.setSession(undefined);
    expect((await setup()).currentSession()).toBeUndefined();
  });

  it("ignores a saved wallet that is no longer supported", async () => {
    localStorage.setItem("robotbounty.wallet", JSON.stringify({ walletId: "gone", address }));
    expect((await setup()).currentSession()).toBeUndefined();
  });

  it("explains a closed xBull window", async () => {
    const { walletError } = await setup();
    expect(walletError({ code: -1, message: "no elements in sequence" }, "xBull").message).toBe(
      "The xBull window was closed.",
    );
  });

  it("keeps the current wallet when connecting another one fails", async () => {
    const connect = async () => Promise.reject({ code: -4, message: "no" });
    const wallets = await setup({ rabet: { connect } });
    wallets.setSession({ walletId: "albedo", address });
    const error = await wallets.requestAccount("rabet").catch((e) => e);
    expect(friendlyError(error, "fund")).toBe("You declined the request in your wallet.");
    expect(wallets.currentSession()?.walletId).toBe("albedo");
  });
});
