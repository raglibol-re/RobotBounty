import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { accountUrl, config, txUrl } from "../config";
import { bountyState, canRefund, fundable, remaining, tokenLabel } from "../lib/bounty";
import { formatDate, fromHex, fromStroops, short, toStroops } from "../lib/format";
import { bountyClient, bountyEvents, getBounty, getPayout, write, type Bounty, type BountyEvent } from "../lib/stellar";
import { useWallet } from "../lib/wallet";
import { TxStatus, useTx } from "../components/TxStatus";
import { TaskText } from "../components/TaskText";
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
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (id === null) return <p className="notice error">Invalid bounty id.</p>;
  if (error) return <p className="notice error">Bounty #{id.toString()}: {error}</p>;
  if (!bounty) return <p>Loading bounty #{id.toString()}…</p>;

  const unit = tokenLabel(bounty.token, config.usdcContract);
  const state = bountyState(bounty);
  const created = search.get("created");
  return (
    <section>
      <p>
        <Link to="/">← All bounties</Link>
      </p>
      <h1>
        Bounty #{id.toString()} <span className={`state ${state}`}>{state}</span>
      </h1>
      {created && (
        <p className="notice success">
          Bounty created.{" "}
          <a href={txUrl(created)} target="_blank" rel="noreferrer">
            View the transaction
          </a>
          . Fund it below so contributors can be paid.
        </p>
      )}
      <p>
        <TaskText termsHash={bounty.terms_hash} full />
      </p>
      <dl className="facts">
        <dt>Reward per submission</dt>
        <dd>
          {fromStroops(bounty.reward)} {unit}
        </dd>
        <dt>Budget</dt>
        <dd>
          {fromStroops(bounty.budget)} {unit}
        </dd>
        <dt>Funded</dt>
        <dd>
          {fromStroops(bounty.funded)} {unit}
        </dd>
        <dt>Paid out</dt>
        <dd>
          {fromStroops(bounty.paid)} {unit} to {bounty.payouts} submission{bounty.payouts === 1 ? "" : "s"}
        </dd>
        <dt>Refunded</dt>
        <dd>
          {fromStroops(bounty.refunded)} {unit}
        </dd>
        <dt>Remaining in contract</dt>
        <dd>
          {fromStroops(remaining(bounty))} {unit}
        </dd>
        <dt>Deadline</dt>
        <dd>{formatDate(bounty.deadline)}</dd>
        <dt>Requester</dt>
        <dd>
          <a href={accountUrl(bounty.requester)} target="_blank" rel="noreferrer">
            {short(bounty.requester)}
          </a>
        </dd>
        <dt>Evaluator</dt>
        <dd>
          <a href={accountUrl(bounty.evaluator)} target="_blank" rel="noreferrer">
            {short(bounty.evaluator)}
          </a>
        </dd>
        <dt>Token</dt>
        <dd>
          <a href={accountUrl(bounty.token)} target="_blank" rel="noreferrer">
            {unit} ({short(bounty.token)})
          </a>
        </dd>
      </dl>
      <RequesterActions id={id} bounty={bounty} onChange={reload} />
      {state === "open" && <SubmitDemonstration id={id} bounty={bounty} onPaid={reload} />}
      <PayoutLookup id={id} />
      <Activity id={id} payouts={bounty.payouts} />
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
    <div className="panel">
      <h2>Requester</h2>
      {open && fundable(bounty) > 0n && (
        <form onSubmit={submitFund} className="row">
          <label>
            Amount to fund
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
          </label>
          <button type="submit" disabled={fund.busy || wallet.wrongNetwork}>
            Fund
          </button>
        </form>
      )}
      {open && fundable(bounty) === 0n && <p className="muted">The bounty is fully funded.</p>}
      <TxStatus state={fund.state} />
      <button onClick={submitRefund} disabled={!refundable || refund.busy || wallet.wrongNetwork}>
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
    <div className="panel">
      <h2>Check a submission</h2>
      <form onSubmit={lookUp} className="row">
        <label>
          Submission ID (SHA-256 of the file)
          <input value={hash} onChange={(e) => setHash(e.target.value)} placeholder="64 hex characters" />
        </label>
        <button type="submit">Check payout</button>
      </form>
      {answer && <p>{answer}</p>}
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
    <div className="panel">
      <h2>Activity</h2>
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
