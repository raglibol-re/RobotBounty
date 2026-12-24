import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { config } from "../config";
import { tokenBalance, XLM_CONTRACT } from "./stellar";
import {
  activeAccount,
  currentSession,
  requestAccount,
  setSession,
  walletName,
  walletNetwork,
  type Session,
} from "./wallets";

interface WalletState {
  address?: string;
  walletName?: string;
  wrongNetwork: boolean;
  usdc?: bigint | "no-trustline";
  xlm?: bigint | "no-account";
  // stillWanted is checked once the wallet has answered, so an abandoned attempt cannot connect late.
  connect: (walletId: string, stillWanted: () => boolean) => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
}

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [session, setCurrent] = useState<Session | undefined>(currentSession);
  const [networkPassphrase, setNetworkPassphrase] = useState<string>();
  const [usdc, setUsdc] = useState<bigint | "no-trustline">();
  const [xlm, setXlm] = useState<bigint | "no-account">();

  const activate = useCallback(async (next: Session | undefined) => {
    const previous = currentSession();
    if (next?.address !== previous?.address || next?.walletId !== previous?.walletId) {
      setXlm(undefined);
      setUsdc(undefined);
      setNetworkPassphrase(undefined);
    }
    setSession(next);
    setCurrent(next);
    if (!next) return;

    // Answers that arrive after the user moved on to another wallet are dropped.
    const ifCurrent = (update: () => void) => currentSession() === next && update();
    const [network, native, token] = await Promise.all([
      walletNetwork(next.walletId),
      tokenBalance(XLM_CONTRACT, next.address).catch(() => "no-account" as const),
      tokenBalance(config.usdcContract, next.address).catch(() => undefined),
    ]);
    ifCurrent(() => {
      setNetworkPassphrase(network);
      setXlm(native as bigint | "no-account");
      setUsdc(token);
    });
  }, []);

  const refresh = useCallback(async () => {
    const before = currentSession();
    if (!before) return;
    const next = await activeAccount(before);
    if (currentSession() === before) await activate(next);
  }, [activate]);

  const connect = useCallback(
    async (walletId: string, stillWanted: () => boolean) => {
      const next = await requestAccount(walletId);
      if (stillWanted()) void activate(next);
    },
    [activate],
  );

  const disconnect = useCallback(() => void activate(undefined), [activate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const wrongNetwork = !!networkPassphrase && networkPassphrase !== config.networkPassphrase;
  return (
    <WalletContext.Provider
      value={{
        address: session?.address,
        walletName: session && walletName(session.walletId),
        wrongNetwork,
        usdc,
        xlm,
        connect,
        disconnect,
        refresh,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const wallet = useContext(WalletContext);
  if (!wallet) throw new Error("useWallet outside WalletProvider");
  return wallet;
}
