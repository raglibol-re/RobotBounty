import { useEffect, useRef, useState, type FormEvent } from "react";
import { txUrl } from "../config";
import { checkSize, submissionId } from "../lib/submission";
import { submitDemonstration, type SubmissionResult } from "../lib/evaluator";
import { amount, listingState } from "../lib/marketplace";
import type { Bounty } from "../lib/stellar";
import { useWallet } from "../lib/wallet";

export function SubmitDemonstration({ id, bounty, onPaid, mismatch }: { mismatch: boolean; id: bigint; bounty: Bounty; onPaid: () => void }) {
  const wallet = useWallet();
  const [file, setFile] = useState<File>();
  const [hash, setHash] = useState<string>();
  const [problem, setProblem] = useState<string | null>(null);
  const [contributor, setContributor] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<SubmissionResult>();
  const [error, setError] = useState<string>();
  const requestInFlight = useRef(false);
  const selection = useRef(0);

  const open = listingState(bounty) === "open";
  useEffect(() => {
    if (wallet.address) setContributor((current) => current || wallet.address!);
  }, [wallet.address]);

  async function choose(selected?: File) {
    if (requestInFlight.current) return;
    const version = ++selection.current;
    setFile(selected);
    setHash(undefined);
    setProblem(null);
    setResult(undefined);
    setError(undefined);
    if (!selected) return;

    const validation = !/\.json$/i.test(selected.name) ? "Choose a canonical JSON demonstration file (.json)." : checkSize(selected.size);
    if (validation) {
      setProblem(validation);
      return;
    }
    try {
      const digest = await submissionId(new Uint8Array(await selected.arrayBuffer()));
      if (version === selection.current) setHash(digest);
    } catch {
      if (version === selection.current) setProblem("The file could not be read. Choose it again.");
    }
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !hash || problem || mismatch || !contributor.trim() || requestInFlight.current || listingState(bounty) !== "open") return;
    requestInFlight.current = true;
    setBusy(true);
    setError(undefined);
    setResult(undefined);
    try {
      const answer = await submitDemonstration(file, id, contributor.trim());
      setResult(answer);
      if (answer.status === "accepted") {
        onPaid();
        wallet.refresh();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }

  if (!open && !busy && !result && !error) return null;

  return (
    <div className="panel panel-section" id="upload-demonstration">
      <h2>Upload demonstration</h2>
      <p className="muted">Upload the original JSON file. The evaluator replays it and releases the reward to the Stellar address you enter if it passes.</p>
      {mismatch ? <p className="notice">This bounty names a different evaluator or task definition. Ask the requester where to submit the demonstration.</p> : open && (
        <form onSubmit={upload}>
          <label className={`dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (busy) return;
              if (event.dataTransfer.files.length > 1) {
                void choose();
                setProblem("Choose one demonstration file at a time.");
              } else void choose(event.dataTransfer.files[0]);
            }}>
            <span className="upload-symbol" aria-hidden="true">↑</span>
            <span><strong>{file ? file.name : "Choose a file or drag it here"}</strong><small>{file ? `${(file.size / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB · JSON` : "Canonical JSON · Up to 1 MB"}</small></span>
            <input className="sr-only" type="file" accept=".json,application/json" disabled={busy}
              onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
          </label>
          {problem && <p className="notice error" role="alert">{problem}</p>}
          {hash && <details className="disclosure"><summary>Submission ID</summary><div className="disclosure-content"><code>{hash}</code></div></details>}
          <label>Stellar payout address
            <input value={contributor} onChange={(event) => setContributor(event.target.value)} placeholder="G…" required disabled={busy} />
            <small>The address needs a trustline for this bounty’s test currency.</small>
          </label>
          <button type="submit" className="primary" disabled={!hash || busy || !contributor.trim() || result?.status === "accepted" || result?.status === "duplicate"}>
            {busy ? "Evaluating…" : "Upload to evaluator"}
          </button>
        </form>
      )}
      {busy && <div className="notice pending" role="status"><strong>Evaluation in progress</strong><p>A reward is sent only if the demonstration passes. Waiting for the evaluator and any payout confirmation.</p></div>}
      {error && <div className="notice error" role="alert"><strong>Payment requires attention</strong><p>{error}</p><a href="#check-payout">Check the submission ID before retrying ↓</a></div>}
      {result && <SubmissionAnswer result={result} bounty={bounty} />}
    </div>
  );
}

function SubmissionAnswer({ result, bounty }: { result: SubmissionResult; bounty: Bounty }) {
  if (result.status === "accepted") {
    return (
      <div className={`notice ${result.tx_hash ? "success" : "pending"}`} role="status">
        <strong>Demonstration accepted</strong>
        {result.tx_hash ? <p>Payment confirmed · {amount(bounty.reward, bounty)} on Testnet. <a href={txUrl(result.tx_hash)} target="_blank" rel="noreferrer">View payout receipt ↗</a></p> : <p>Payment pending confirmation. Check the submission ID for a payout record.</p>}
      </div>
    );
  }
  return (
    <div className="notice error" role="status">
      <strong>{result.status === "duplicate" ? "Duplicate submission · No new payment" : "Demonstration rejected"}</strong>
      {result.reason && <p>{result.reason}</p>}
    </div>
  );
}
