import { useEffect, useRef, useState } from "react";
import { useWallet } from "../lib/wallet";
import { listWallets, type WalletOption } from "../lib/wallets";

export function WalletPicker({ onClose }: { onClose: () => void }) {
  const wallet = useWallet();
  const dialog = useRef<HTMLDialogElement>(null);
  const attempt = useRef(0);
  const [options, setOptions] = useState<WalletOption[]>();
  const [waitingFor, setWaitingFor] = useState<WalletOption>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    let open = true;
    void listWallets().then((found) => {
      // Usable wallets first, otherwise in the order of the registry.
      if (open) setOptions(found.sort((a, b) => Number(b.available) - Number(a.available)));
    });
    return () => {
      open = false;
      attempt.current++;
      element?.close();
    };
  }, []);

  async function choose(option: WalletOption) {
    // Albedo does not report a closed window, so another wallet can be chosen while one is pending.
    const mine = ++attempt.current;
    const stillWanted = () => attempt.current === mine;
    setError(undefined);
    setWaitingFor(option);
    try {
      await wallet.connect(option.id, stillWanted);
      if (stillWanted()) onClose();
    } catch (e) {
      if (!stillWanted()) return;
      setError(e instanceof Error ? e.message : String(e));
      setWaitingFor(undefined);
    }
  }

  return (
    <dialog ref={dialog} className="picker" aria-labelledby="picker-title" onCancel={onClose}>
      <div className="picker-head">
        <h2 id="picker-title">Connect a wallet</h2>
        <button type="button" className="link" onClick={onClose}>
          Close
        </button>
      </div>
      {!options && <p className="muted">Looking for wallets…</p>}
      <ul>
        {options?.map((option) => {
          const content = (
            <>
              <img src={option.icon} alt="" width={28} height={28} />
              <span>{option.name}</span>
            </>
          );
          return (
            <li key={option.id}>
              {option.available ? (
                <button type="button" onClick={() => choose(option)}>
                  {content}
                  {waitingFor?.id === option.id && <small>Waiting…</small>}
                </button>
              ) : (
                <a href={option.url} target="_blank" rel="noreferrer">
                  {content}
                  <small>Install</small>
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className={error ? "error-text" : "muted"}>
        {error ?? (waitingFor ? `Confirm the connection in ${waitingFor.name}.` : "Use an account on Stellar testnet.")}
      </p>
    </dialog>
  );
}
