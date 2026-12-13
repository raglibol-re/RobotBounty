import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getAddress, getNetworkDetails, isConnected, requestAccess } from "@stellar/freighter-api";
import { config } from "../config";
import { tokenBalance, XLM_CONTRACT } from "./stellar";

interface WalletState {
  installed: boolean | null;
  address?: string;
  networkPassphrase?: string;
  wrongNetwork: boolean;
  usdc?: bigint | "no-trustline";
  xlm?: bigint | "no-account";
  error?: string;
  connect: () => Promise<void>;
  refresh: () => Promise<void>;
}

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [address, setAddress] = useState<string>();
  const [networkPassphrase, setNetworkPassphrase] = useState<string>();
  const [usdc, setUsdc] = useState<bigint | "no-trustline">();
  const [xlm, setXlm] = useState<bigint | "no-account">();
  const [error, setError] = useState<string>();

  const loadBalances = useCallback(async (account: string) => {
    try {
      setXlm((await tokenBalance(XLM_CONTRACT, account)) as bigint);
    } catch {
      setXlm("no-account");
    }
    try {
      setUsdc(await tokenBalance(config.usdcContract, account));
    } catch {
      setUsdc(undefined);
    }
  }, []);

  const refresh = useCallback(async () => {
    const connected = await isConnected();
    setInstalled(connected.isConnected);
    if (!connected.isConnected) return;
    const network = await getNetworkDetails();
    if (!network.error) setNetworkPassphrase(network.networkPassphrase);
    const current = await getAddress();
    if (current.address) {
      setAddress(current.address);
      await loadBalances(current.address);
    }
  }, [loadBalances]);

  const connect = useCallback(async () => {
    setError(undefined);
    const access = await requestAccess();
    if (access.error) {
      setError(access.error.message ?? "Freighter did not grant access.");
      return;
    }
    await refresh();
  }, [refresh]);

  useEffect(() => {
    refresh().catch((e) => setError(String(e)));
  }, [refresh]);

  const wrongNetwork = !!networkPassphrase && networkPassphrase !== config.networkPassphrase;
  return (
    <WalletContext.Provider
      value={{ installed, address, networkPassphrase, wrongNetwork, usdc, xlm, error, connect, refresh }}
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
