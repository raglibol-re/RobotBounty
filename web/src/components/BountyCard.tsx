import { Link } from "react-router-dom";
import { remaining } from "../lib/bounty";
import { formatDate, toHex } from "../lib/format";
import { amount, listingState, stackTitle, stateLabel } from "../lib/marketplace";
import { media } from "../lib/media";
import type { BountyEntry } from "../lib/stellar";

export function BountyCard({ entry, stackHash, showImage = true }: {
  entry: BountyEntry; stackHash?: string; showImage?: boolean;
}) {
  const { id, bounty, note } = entry;
  const stacking = bounty && toHex(bounty.terms_hash) === stackHash;
  const status = bounty && listingState(bounty);
  return (
    <article className={showImage ? "bounty-card" : "bounty-card bounty-card-text"}>
      {showImage && <Link to={`/bounty/${id}`} className="bounty-image" tabIndex={-1} aria-hidden="true">
        {stacking ? <img src={media.stacking} alt="" /> : <span className="custom-visual"><span>RB</span> <b>#{id.toString()}</b></span>}
      </Link>}
      <div className="bounty-copy">
        <p className="listing-meta">Bounty #{id.toString()}{stacking && <> <span aria-hidden="true">·</span> Simulation</>}</p>
        <h3><Link to={`/bounty/${id}`}>{stacking ? stackTitle : bounty ? "Custom terms" : "Bounty details unavailable"}</Link></h3>
        <p className="muted">{stacking ? "Pick up the blue block, place it on the green one, and leave the stack standing." : bounty ? "The requester defines the task and evaluation criteria for this bounty." : note}</p>
      </div>
      {bounty && status && (
        <div className="listing-reward">
          <span className={`state ${status}`}>{stateLabel[status]}</span>
          <strong>{amount(bounty.reward, bounty)}</strong>
          <div className="muted">per accepted demo · Testnet</div>
          <div className="listing-facts">
            <span>{amount(remaining(bounty), bounty)} remaining</span>
            <span>{bounty.payouts} paid</span>
            <time dateTime={new Date(Number(bounty.deadline) * 1000).toISOString()}>Deadline {formatDate(bounty.deadline)}</time>
          </div>
        </div>
      )}
      <Link to={`/bounty/${id}`} className="card-arrow" aria-label={`View bounty ${id}`}>↗</Link>
    </article>
  );
}
