import { useEffect, useState, type FormEvent } from "react";
import { config, txUrl } from "../config";
import { checkSize, submissionId } from "../lib/submission";
import { submitDemonstration, type SubmissionResult } from "../lib/evaluator";
import type { Bounty } from "../lib/stellar";
import { useWallet } from "../lib/wallet";

export function SubmitDemonstration({ id, bounty, onPaid }: { id: bigint; bounty: Bounty; onPaid: () => void }) {
  const wallet = useWallet();
  const [file, setFile] = useState<File>();
  const [hash, setHash] = useState<string>();
  const [problem, setProblem] = useState<string | null>(null);
  const [contributor, setContributor] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SubmissionResult>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (wallet.address) setContributor((current) => current || wallet.address!);
  }, [wallet.address]);

  async function choose(selected?: File) {
    setFile(selected);
    setHash(undefined);
    setResult(undefined);
    setError(undefined);
    if (!selected) return;
    const sizeProblem = checkSize(selected.size);
    setProblem(sizeProblem);
    if (!sizeProblem) setHash(await submissionId(new Uint8Array(await selected.arrayBuffer())));
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || problem) return;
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
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const full = bounty.funded - bounty.paid < bounty.reward;
  return (
    <div className="panel">
      <h2>Submit a demonstration</h2>
      <p className="muted">
        The file goes to the evaluator, not to the contract. If the evaluator accepts it, it pays the reward to the
        contributor address in the same step.
      </p>
      <p>
        No demonstration at hand? Download a scripted example from the evaluator:{" "}
        <a href={`${config.evaluatorUrl}/sample?variant=near`}>near layout</a> or{" "}
        <a href={`${config.evaluatorUrl}/sample?variant=far`}>far layout</a>. Each example can be paid once per
        bounty.
      </p>
      {full && <p className="notice">This bounty has no funded budget left for another reward right now.</p>}
      <form onSubmit={upload}>
        <label>
          Demonstration file (canonical submission JSON, at most 1 MB)
          <input type="file" accept=".json,application/json" onChange={(e) => choose(e.target.files?.[0])} />
        </label>
        {problem && <p className="notice error">{problem}</p>}
        {hash && (
          <p>
            Submission ID (SHA-256, computed in your browser): <code>{hash}</code>
          </p>
        )}
        <label>
          Pay to (contributor address, needs a trustline for the bounty token)
          <input value={contributor} onChange={(e) => setContributor(e.target.value)} placeholder="G…" required />
        </label>
        <button type="submit" disabled={!hash || busy || !contributor.trim()}>
          {busy ? "Evaluating…" : "Upload to evaluator"}
        </button>
      </form>
      {busy && <p className="notice pending">The evaluator is replaying the demonstration and paying it. This takes a few seconds.</p>}
      {error && <p className="notice error">{error}</p>}
      {result && <SubmissionAnswer result={result} />}
    </div>
  );
}

function SubmissionAnswer({ result }: { result: SubmissionResult }) {
  if (result.status === "accepted")
    return (
      <p className="notice success">
        Accepted and paid.{" "}
        {result.tx_hash && (
          <a href={txUrl(result.tx_hash)} target="_blank" rel="noreferrer">
            View the payout on stellar.expert
          </a>
        )}
      </p>
    );
  return (
    <p className="notice error">
      {result.status === "duplicate" ? "Duplicate" : "Rejected"}: {result.reason}
    </p>
  );
}
