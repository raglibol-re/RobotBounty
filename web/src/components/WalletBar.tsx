import { useWallet } from "../lib/wallet";
import { fromStroops, short } from "../lib/format";
import { accountUrl } from "../config";

export function WalletBar() {
  const wallet = useWallet();

  if (wallet.installed === false) {
    return (
      <div className="wallet">
        <span>
          <a className="button secondary" href="https://www.freighter.app/" target="_blank" rel="noreferrer">Get Freighter ↗</a>
        </span>
      </div>
    );
  }
  if (!wallet.address) {
    return (
      <div className="wallet">
        <button type="button" onClick={wallet.connect}>Connect Freighter</button>
        {wallet.error && <span className="error-text">{wallet.error}</span>}
      </div>
    );
  }
  return (
    <div className="wallet">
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
    </div>
  );
}

export function WalletWarnings() {
  const wallet = useWallet();
  return (
    <>
      {wallet.wrongNetwork && (
        <p className="notice error">
          Freighter is not on testnet. Switch the network in Freighter to Testnet. RobotBounty only runs on testnet.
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
