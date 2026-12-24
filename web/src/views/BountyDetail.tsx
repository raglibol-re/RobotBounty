import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { accountUrl, config, txUrl } from "../config";
import { bountyState, canRefund, fundable, remaining, tokenLabel } from "../lib/bounty";
import { fromHex, fromStroops, short, toStroops } from "../lib/format";
import { bountyClient, bountyEvents, getBounty, getPayout, write, type Bounty, type BountyEvent } from "../lib/stellar";
import { useWallet } from "../lib/wallet";
import { TxStatus, useTx } from "../components/TxStatus";
import { useTask } from "../components/TaskText";
import { DatasetPreview, LocalExport, hasSampleDataset } from "../components/DatasetPreview";
import { StackCriteria, StackDeliverables } from "../components/StackCriteria";
import { WalletBar, WalletWarnings } from "../components/WalletBar";
import { amount, listingState, stackTitle, stateLabel } from "../lib/marketplace";
import { Deadline, MarketplaceLink, Reward, StackPreview } from "../components/RequestTerms";
import { evaluatorHealth } from "../lib/evaluator";
import { useDeadline } from "../lib/useDeadline";
import { SubmitDemonstration } from "../components/SubmitDemonstration";

export function BountyDetail() {
  const { id: param } = useParams();
  const [search] = useSearchParams();
  const id = /^\d+$/.test(param ?? "") ? BigInt(param!) : null;
  const [bounty, setBounty] = useState<Bounty>();
  const [error, setError] = useState<string>();

  const reload = useCallback(async () => {
    if (id === null) return;
    try {
      setBounty(await getBounty(id));
      setError(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }, [id]);

  useEffect(() => { void reload(); }, [reload]);

  if (id === null || !bounty) {
    return (
      <section className="wrap page">
        <MarketplaceLink />
        <div className="empty-band" role={error || id === null ? "alert" : "status"}>
          <div>
            <h1>{id === null ? "Invalid bounty ID" : error ? `Bounty #${id} is unavailable` : `Loading bounty #${id}…`}</h1>
            {error && <p>{error}</p>}
          </div>
          {error && <button className="secondary" onClick={reload}>Try again</button>}
        </div>
      </section>
    );
  }

  return <>
    {error && <div className="wrap"><p className="notice" role="status">Could not refresh bounty details. <button className="link" onClick={reload}>Try again</button></p></div>}
    <BountyPage id={id} bounty={bounty} created={search.get("created")} reload={reload} />
  </>;
}

function BountyPage({ id, bounty, created, reload }: {
  id: bigint; bounty: Bounty; created: string | null; reload: () => void;
}) {
  const wallet = useWallet();
  const { task, hash } = useTask(bounty.terms_hash);
  useDeadline(Number(bounty.deadline) * 1000);
  const title = task ? stackTitle : task === null ? "Custom terms" : `Bounty #${id}`;
  const status = listingState(bounty);
  const open = status === "open";
  const unit = tokenLabel(bounty.token, config.usdcContract);
  const createdTx = created && /^[0-9a-f]{64}$/i.test(created) ? created : null;
  const publishedSample = hasSampleDataset(id, hash);
  const [mismatch, setMismatch] = useState(false);
  useEffect(() => {
    if (!open || !task) return;
    let active = true;
    evaluatorHealth().then((health) => {
      if (active) setMismatch(health.evaluator !== bounty.evaluator ||
        health.contract !== config.contractId || health.terms_hash !== hash);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [open, task, bounty.evaluator, hash]);
  return (
    <section className="wrap page detail-page">
      <div className="brief-path">
        <MarketplaceLink />
        <span>Bounty #{id.toString()}</span>
      </div>
      {createdTx && (
        <p className="notice success">
          Bounty created. <a href={txUrl(createdTx)} target="_blank" rel="noreferrer">View the creation transaction ↗</a>
          {bounty.funded === 0n && <> · Fund the reward here when you’re ready.</>}
        </p>
      )}
      <div className="detail-layout">
        <div className="brief-intro">
          <h1>{title}</h1>
          <p className="lead">{task ? "Use the simulated SO-101 arm to pick up the blue block, place it on the green block, and release the gripper." : task === null ? "Ask the requester for the task definition and submission instructions that match this bounty’s terms hash." : "Reading the published task details…"}</p>
          {task && <figure className="task-media">
            <StackPreview />
            <figcaption className="media-caption">
              <span>SO-101 · MuJoCo simulation</span>
              <a href="#task">View requirements ↓</a>
            </figcaption>
          </figure>}
        </div>
        <div className="detail-main">
          <section className="brief-conditions" id="task">
            <h2>Acceptance criteria</h2>
            {task ? <>
              <StackCriteria />
              <h2>Recording and delivery</h2>
              <StackDeliverables />
              <p className="muted">{task.name} uses a MuJoCo replay to check the motion and final stack. Submit the original JSON file with the recorded joint targets.</p>
            </> : <p className="muted">{task === null ? "The requester supplies the acceptance rules, license, and required recording format. Their evaluator handles submissions." : "Loading published terms…"}</p>}
          </section>
          {task && <SubmitDemonstration id={id} bounty={bounty} onPaid={reload} mismatch={mismatch} />}
          {publishedSample && <DatasetPreview />}
          <LocalExport id={id} />
          <Activity id={id} payouts={bounty.payouts} />
          <PayoutLookup id={id} />
          <details className="disclosure technical">
            <summary>Contract and terms details</summary>
            <div className="disclosure-content">
              <dl className="ruled-facts">
                <div><dt>Contract</dt><dd><a href={accountUrl(config.contractId)} target="_blank" rel="noreferrer">{config.contractId}</a></dd></div>
                <div><dt>Terms hash</dt><dd><code>{hash}</code></dd></div>
                <div><dt>Requester</dt><dd><a href={accountUrl(bounty.requester)} target="_blank" rel="noreferrer">{bounty.requester}</a></dd></div>
                <div><dt>Evaluator</dt><dd><a href={accountUrl(bounty.evaluator)} target="_blank" rel="noreferrer">{bounty.evaluator}</a></dd></div>
                <div><dt>Token · {unit}</dt><dd><a href={accountUrl(bounty.token)} target="_blank" rel="noreferrer">{bounty.token}</a></dd></div>
              </dl>
              {task && <pre><code>{JSON.stringify(task.document, null, 2)}</code></pre>}
            </div>
          </details>
        </div>
        <aside className="detail-aside">
          <div className="panel sticky-panel reward-card">
            <div className="reward-heading">
              <span className={`state ${status}`}>{stateLabel[status]}</span>
              <span>Stellar Testnet</span>
            </div>
            <Reward value={fromStroops(bounty.reward)} unit={unit === "test token" && bounty.reward !== 10_000_000n ? "test tokens" : unit} />
            <dl className="ruled-facts">
              <div><dt>Funded</dt><dd>{amount(bounty.funded, bounty)}</dd></div>
              <div><dt>Remaining</dt><dd>{amount(remaining(bounty), bounty)}</dd></div>
              <div><dt>Deadline</dt><dd><Deadline date={new Date(Number(bounty.deadline) * 1000)} /></dd></div>
            </dl>
            {open && task && !mismatch && <>
              <a className="button primary full-width" href="#upload-demonstration">Upload demonstration <span aria-hidden="true">↓</span></a>
              <p className="field-help">The evaluator replays your recording. If it passes, the reward goes to your Stellar address.</p>
            </>}
            {open && (task === null || mismatch) && <p className="muted">Contact the requester for their evaluator’s submission workflow.</p>}
            {!open && <p className="muted">{status === "unfunded" ? "The requester must fund this bounty before it can pay contributors." : status === "fully-paid" ? "There is no funded budget left for another reward." : "This bounty is closed to submissions."}</p>}
            {task && <a className="text-link mobile-criteria" href="#task">Acceptance criteria ↓</a>}
            {task && <div className="sample-links">
              <p>Sample recordings</p>
              <div className="actions">
                <a className="text-link" href={`${config.evaluatorUrl}/sample?variant=near`} download="robotbounty-near.json">Near sample ↓</a>
                <a className="text-link" href={`${config.evaluatorUrl}/sample?variant=far`} download="robotbounty-far.json">Far sample ↓</a>
              </div>
            </div>}
            <details className="disclosure funding-breakdown">
              <summary>Funding breakdown</summary>
              <dl className="ruled-facts">
              <div><dt>Budget</dt><dd>{amount(bounty.budget, bounty)}</dd></div>
              <div><dt>Paid out</dt><dd>{amount(bounty.paid, bounty)} · {bounty.payouts} {bounty.payouts === 1 ? "submission" : "submissions"}</dd></div>
              <div><dt>Refunded</dt><dd>{amount(bounty.refunded, bounty)}</dd></div>
              </dl>
            </details>
            {wallet.address !== bounty.requester && <details className="disclosure"><summary>Requester tools</summary><div className="disclosure-content">
              <p>Funding and refunds are available to the wallet that created this bounty.</p>
              <WalletBar />
              <WalletWarnings />
            </div></details>}
          </div>
          <RequesterActions id={id} bounty={bounty} onChange={reload} />
        </aside>
      </div>
    </section>
  );
}

function RequesterActions({ id, bounty, onChange }: { id: bigint; bounty: Bounty; onChange: () => void }) {
  const wallet = useWallet();
  const fund = useTx();
  const refund = useTx();
  const open = bountyState(bounty) === "open";
  const [amount, setAmount] = useState(() => fromStroops(fundable(bounty)));

  if (wallet.address !== bounty.requester) return null;

  async function submitFund(event: FormEvent) {
    event.preventDefault();
    const sent = await fund.run("Fund bounty", async () =>
      write<null>("fund", () => bountyClient(wallet.address).fund({ bounty_id: id, amount: toStroops(amount) })),
    );
    if (sent) {
      onChange();
      wallet.refresh();
    }
  }

  async function submitRefund() {
    const sent = await refund.run(
      "Refund",
      async () => write<bigint>("refund", () => bountyClient(wallet.address).refund({ bounty_id: id })),
      (value) => `Refunded ${fromStroops(value.result)}`,
    );
    if (sent) {
      onChange();
      wallet.refresh();
    }
  }

  const refundable = canRefund(bounty);
  return (
    <div className="panel panel-section requester-card">
      <h2>Manage this bounty</h2>
      <WalletWarnings />
      {open && fundable(bounty) > 0n && (
        <form onSubmit={submitFund} className="row">
          <label>
            Amount to fund (test currency)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
          </label>
          <button type="submit" disabled={fund.busy || wallet.wrongNetwork}>
            Fund bounty
          </button>
        </form>
      )}
      {open && fundable(bounty) === 0n && <p className="muted">The bounty is fully funded.</p>}
      <TxStatus state={fund.state} />
      <button className="secondary" onClick={submitRefund} disabled={!refundable || refund.busy || wallet.wrongNetwork}>
        Refund remaining budget
      </button>{" "}
      <span className="muted">
        {refundable
          ? `${fromStroops(remaining(bounty))} can be refunded.`
          : open
            ? "Available after the deadline."
            : "Nothing left to refund."}
      </span>
      <TxStatus state={refund.state} />
    </div>
  );
}

function PayoutLookup({ id }: { id: bigint }) {
  const [hash, setHash] = useState("");
  const [answer, setAnswer] = useState<string>();

  async function lookUp(event: FormEvent) {
    event.preventDefault();
    try {
      const paid = await getPayout(id, fromHex(hash.trim()));
      setAnswer(paid ? `Paid to ${paid}.` : "Not paid in this bounty.");
    } catch (e) {
      setAnswer(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="panel panel-section" id="check-payout">
      <h2>Check a payment</h2>
      <form onSubmit={lookUp} className="row">
        <label>
          Submission ID (SHA-256 of the file)
          <input value={hash} onChange={(e) => setHash(e.target.value)} placeholder="64 hex characters" />
        </label>
        <button type="submit">Check payout</button>
      </form>
      {answer && <p role="status">{answer}</p>}
    </div>
  );
}

function Activity({ id, payouts }: { id: bigint; payouts: number }) {
  const [events, setEvents] = useState<BountyEvent[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    bountyEvents(id)
      .then(setEvents)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id, payouts]);

  return (
    <div className="panel panel-section">
      <h2>Payment and funding activity</h2>
      <p className="muted">
        From contract events. The RPC server keeps events for about a week, so older activity may be missing here.
        The amounts above always come from the contract state.
      </p>
      {error && <p className="muted">History is not available right now.</p>}
      {events && events.length === 0 && <p className="muted">No recent events.</p>}
      {events && events.length > 0 && (
        <ul>
          {events.map((event) => (
            <li key={`${event.txHash}-${event.name}`}>
              {new Date(event.time).toLocaleString()}: {event.name.replace(/_/g, " ")}{" "}
              <a href={txUrl(event.txHash)} target="_blank" rel="noreferrer">
                {short(event.txHash)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
