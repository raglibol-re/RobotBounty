import { Link, useSearchParams } from "react-router-dom";
import { EggExample } from "../components/EggExample";
import { showEggExample } from "../demo/egg";
import { BountyCard } from "../components/BountyCard";
import { WalletBar, WalletWarnings } from "../components/WalletBar";
import { selectBounties, type Filter, type Sort } from "../lib/marketplace";
import { useBounties } from "../lib/useBounties";
import { useWallet } from "../lib/wallet";

export function BountyList({ personal = false }: { personal?: boolean }) {
  const { address } = useWallet();
  const { entries, error, retry, stackHash } = useBounties();
  const [params, setParams] = useSearchParams();
  const view = params.get("filter");
  const filter: Filter = personal ? "mine" : view === "mine" || view === "all" ? view : "open";
  const query = params.get("q") ?? "";
  const order = params.get("sort");
  const sort: Sort = order === "deadline" || order === "reward" ? order : "newest";
  const needsWallet = filter === "mine" && !address;
  const shown = selectBounties(entries ?? [], { filter, search: query, sort, address, stackHash });
  const partial = entries?.some((entry) => !entry.bounty);

  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return (
    <section className="wrap page">
      <div className="page-heading heading-action">
        <div>
          <h1>{personal ? "My bounties" : "Marketplace"}</h1>
          <p className="lead">{personal ? "Find the requests you published and manage funding, activity, and eligible refunds." : "Find a task you can demonstrate. Upload a recording that passes the published checks to earn the reward."}</p>
        </div>
        <Link className="button primary" to="/create">Create a bounty ↗</Link>
      </div>

      {showEggExample(filter, query) && <EggExample />}
      {filter === "mine" && <WalletWarnings />}
      <div className="market-controls">
        {!personal && <div className="tabs" role="group" aria-label="Bounty visibility">
          <button type="button" aria-pressed={filter === "open"} onClick={() => change("filter", "")}>Open for submissions</button>
          <button type="button" aria-pressed={filter === "mine"} onClick={() => change("filter", "mine")}>Created by me</button>
          <button type="button" aria-pressed={filter === "all"} onClick={() => change("filter", "all")}>All</button>
        </div>}
        <div className="market-fields">
          <label><span className="sr-only">Search bounties</span><input type="search" value={query} onChange={(event) => change("q", event.target.value)} placeholder="Search bounties" /></label>
          <label><span className="sr-only">Sort bounties</span><select value={sort} onChange={(event) => change("sort", event.target.value === "newest" ? "" : event.target.value)}>
            <option value="newest">Newest first</option>
            <option value="deadline">Earliest deadline</option>
            <option value="reward">Highest reward</option>
          </select></label>
        </div>
      </div>

      {needsWallet ? (
        <div className="empty-band">
          <div><h2>Connect to see your bounties</h2><p>RobotBounty uses your Freighter address to find the requests you created.</p></div>
          <WalletBar />
        </div>
      ) : error ? (
        <div className="empty-band" role="alert">
          <div><h2>Bounties could not be loaded</h2><p>{error}</p></div>
          <button className="secondary" type="button" onClick={retry}>Try again</button>
        </div>
      ) : !entries ? (
        <div className="empty-band" role="status"><div><h2>Loading bounties…</h2><p>Reading requests from Stellar Testnet.</p></div></div>
      ) : (
        <>
          {partial && <p className="notice">Some bounty records are unavailable. The All filter includes links to those records.</p>}
          <div className="results-label" aria-live="polite">{shown.length} {shown.length === 1 ? "bounty" : "bounties"}</div>
          {shown.length ? (
            <div className="bounty-grid">{shown.map((entry) => <BountyCard key={entry.id.toString()} entry={entry} stackHash={stackHash} />)}</div>
          ) : (
            <div className="empty-band">
              <div>
                <h2>{entries.length === 0 ? "No bounties yet" : "No bounties match this view"}</h2>
                <p>{entries.length === 0 ? "Publish the first request for a demonstration." : filter === "open" && !query ? "There are no funded requests currently open for another paid submission. You can still browse previous requests." : "Try a different search or open the full marketplace."}</p>
              </div>
              {entries.length === 0
                ? <Link className="text-link" to="/create">Create a bounty →</Link>
                : personal
                  ? <Link className="text-link" to="/marketplace?filter=all">See all bounties →</Link>
                  : <button className="secondary" onClick={() => setParams({ filter: "all" }, { replace: true })}>Show all bounties</button>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
