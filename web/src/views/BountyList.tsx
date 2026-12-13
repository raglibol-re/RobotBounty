import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listBounties, type Bounty } from "../lib/stellar";
import { bountyState, remaining, tokenLabel } from "../lib/bounty";
import { config } from "../config";
import { formatDate, fromStroops } from "../lib/format";
import { useWallet } from "../lib/wallet";
import { TaskText } from "../components/TaskText";

type Filter = "open" | "mine" | "all";

export function BountyList() {
  const { address } = useWallet();
  const [entries, setEntries] = useState<{ id: bigint; bounty?: Bounty; note?: string }[]>();
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<Filter>("open");

  useEffect(() => {
    listBounties()
      .then(setEntries)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const shown = (entries ?? [])
    .filter(({ bounty }) => {
      if (filter === "all") return true;
      if (!bounty) return false;
      if (filter === "mine") return bounty.requester === address;
      return bountyState(bounty) === "open" && remaining(bounty) >= bounty.reward;
    })
    .reverse();

  return (
    <section>
      <h1>Bounties</h1>
      <p className="muted">
        Robotics teams fund bounties for demonstration data. Contributors upload a demonstration, the evaluator
        checks it, and each accepted submission is paid once in USDC.
      </p>
      <div className="tabs">
        <button className={filter === "open" ? "active" : ""} onClick={() => setFilter("open")}>
          Open for submissions
        </button>
        <button className={filter === "mine" ? "active" : ""} onClick={() => setFilter("mine")} disabled={!address}>
          Created by me
        </button>
        <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>
          All
        </button>
      </div>
      {error && <p className="notice error">Could not load bounties: {error}</p>}
      {!entries && !error && <p>Loading bounties from the contract…</p>}
      {entries && shown.length === 0 && <p>No bounties match this filter.</p>}
      {shown.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Task</th>
              <th>Reward</th>
              <th>Remaining</th>
              <th>Deadline</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ id, bounty, note }) => (
              <tr key={id.toString()}>
                <td>
                  <Link to={`/bounty/${id}`}>#{id.toString()}</Link>
                </td>
                {bounty ? (
                  <>
                    <td>
                      <TaskText termsHash={bounty.terms_hash} />
                    </td>
                    <td>{fromStroops(bounty.reward)} {tokenLabel(bounty.token, config.usdcContract)}</td>
                    <td>{fromStroops(remaining(bounty))} {tokenLabel(bounty.token, config.usdcContract)}</td>
                    <td>{formatDate(bounty.deadline)}</td>
                    <td>
                      <span className={`state ${bountyState(bounty)}`}>{bountyState(bounty)}</span>
                    </td>
                  </>
                ) : (
                  <td colSpan={5} className="muted">
                    {note}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
