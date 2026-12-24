import { useState } from "react";
import { useWallet } from "../lib/wallet";
import { fromStroops, short } from "../lib/format";
import { accountUrl } from "../config";
import { WalletPicker } from "./WalletPicker";

export function WalletBar() {
  const wallet = useWallet();
  const [picking, setPicking] = useState(false);

  // The picker keeps one place in the tree, so it is not remounted when the account appears.
  return (
    <div className="wallet">
      {wallet.address ? (
        <>
          <span className="muted">{wallet.walletName}</span>
          <a href={accountUrl(wallet.address)} target="_blank" rel="noreferrer" title={wallet.address}>
            {short(wallet.address)}
          </a>
          <span>
            {wallet.xlm === "no-account" ? "Not funded" : wallet.xlm !== undefined ? `${fromStroops(wallet.xlm)} XLM` : "…"}
          </span>
          <span>
            {wallet.usdc === "no-trustline"
              ? "No USDC trustline"
              : wallet.usdc !== undefined
                ? `${fromStroops(wallet.usdc)} USDC`
                : "…"}
          </span>
          <button type="button" className="link" onClick={wallet.refresh}>
            Refresh
          </button>
          <button type="button" className="link" onClick={() => setPicking(true)}>
            Change
          </button>
          <button type="button" className="link" onClick={wallet.disconnect}>
            Disconnect
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setPicking(true)}>Connect wallet</button>
      )}
      {picking && <WalletPicker onClose={() => setPicking(false)} />}
    </div>
  );
}

export function WalletWarnings() {
  const wallet = useWallet();
  return (
    <>
      {wallet.wrongNetwork && (
        <p className="notice error">
          {wallet.walletName} is not on testnet. Switch its network to Testnet and press Refresh. RobotBounty only runs on
          testnet.
        </p>
      )}
      {wallet.address && wallet.xlm === "no-account" && (
        <p className="notice">
          This account does not exist on testnet yet.{" "}
          <a href={`https://friendbot.stellar.org/?addr=${wallet.address}`} target="_blank" rel="noreferrer">
            Fund it with Friendbot
          </a>{" "}
          and press Refresh.
        </p>
      )}
      {wallet.address && wallet.usdc === "no-trustline" && wallet.xlm !== "no-account" && (
        <p className="notice">
          This account has no USDC trustline, so it cannot hold test USDC.{" "}
          <a href="https://github.com/raglibol-re/RobotBounty#get-test-usdc" target="_blank" rel="noreferrer">
            How to add the trustline and get test USDC
          </a>
          .
        </p>
      )}
    </>
  );
}
