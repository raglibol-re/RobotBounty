import type { ModuleInterface } from "@creit.tech/stellar-wallets-kit/types";
import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { HanaModule } from "@creit.tech/stellar-wallets-kit/modules/hana";
import { RabetModule } from "@creit.tech/stellar-wallets-kit/modules/rabet";
import { VarialModule } from "@creit.tech/stellar-wallets-kit/modules/varial";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import { config } from "../config";

// To support another wallet, add its module here. It must be able to sign for testnet:
// MetaMask (mainnet only) and LOBSTR (ignores the requested network) are left out for that reason.
const modules: ModuleInterface[] = [
  new VarialModule(),
  new xBullModule(),
  new AlbedoModule(),
  new RabetModule(),
  new HanaModule(),
];

// Freighter was renamed to Varial in October 2026.
const LABELS: Record<string, string> = { varial: "Varial (formerly Freighter)" };

export interface WalletOption {
  id: string;
  name: string;
  icon: string;
  url: string;
  available: boolean;
}

export interface Session {
  walletId: string;
  address: string;
}

const STORAGE_KEY = "robotbounty.wallet";

function moduleById(id: string): ModuleInterface {
  const module = modules.find((m) => m.productId === id);
  if (!module) throw new Error("This wallet is not supported.");
  return module;
}

function load(): Session | undefined {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Session | null;
    if (saved?.address && modules.some((m) => m.productId === saved.walletId)) return saved;
  } catch {
    // Storage blocked or unreadable: start disconnected.
  }
  return undefined;
}

let session = load();

export const currentSession = () => session;

export function setSession(next: Session | undefined) {
  session = next;
  try {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the connection lasts until the page is reloaded.
  }
}

export const walletName = (id: string) => moduleById(id).productName;

// Wallet modules reject with plain { code, message } objects. SEP-43 uses -4 for "user rejected".
export function walletError(error: unknown, name: string): Error {
  const { code, message } = (error ?? {}) as { code?: number; message?: string };
  if (code === -4) return new Error("User rejected the request");
  // What xBull reports when its window is closed.
  if (message === "no elements in sequence") return new Error(`The ${name} window was closed.`);
  return new Error(message || (typeof error === "string" && error) || `${name} did not answer.`);
}

export function listWallets(): Promise<WalletOption[]> {
  return Promise.all(
    modules.map(async (m) => {
      const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1000));
      return {
        id: m.productId,
        name: LABELS[m.productId] ?? m.productName,
        icon: m.productIcon,
        url: m.productUrl,
        available: await Promise.race([m.isAvailable(), timeout]).catch(() => false),
      };
    }),
  );
}

// Asks the wallet for its account. The previous session stays active if the user declines.
export async function requestAccount(id: string): Promise<Session> {
  const module = moduleById(id);
  try {
    const { address } = await module.getAddress();
    if (!address) throw new Error(`${module.productName} did not share an account.`);
    return { walletId: id, address };
  } catch (error) {
    throw walletError(error, module.productName);
  }
}

// Varial can report its active account without a prompt, so switching accounts there is picked up.
// The other wallets may open a window when asked, so their account is kept until the user reconnects.
export async function activeAccount(current: Session): Promise<Session | undefined> {
  if (current.walletId !== "varial") return current;
  try {
    const { address } = await moduleById(current.walletId).getAddress({ skipRequestAccess: true });
    return { ...current, address };
  } catch {
    return undefined;
  }
}

// Undefined when the wallet cannot tell. Those wallets get the network with each signing request.
export async function walletNetwork(id: string): Promise<string | undefined> {
  try {
    return (await moduleById(id).getNetwork()).networkPassphrase;
  } catch {
    return undefined;
  }
}

export async function signWithWallet(txXdr: string, address?: string) {
  if (!session) throw new Error("Connect a wallet first.");
  const module = moduleById(session.walletId);
  try {
    return await module.signTransaction(txXdr, {
      networkPassphrase: config.networkPassphrase,
      address: address ?? session.address,
    });
  } catch (error) {
    throw walletError(error, module.productName);
  }
}
