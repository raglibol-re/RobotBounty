import { useState } from "react";
import { Link } from "react-router-dom";
import { BountyCard } from "../components/BountyCard";
import { EggExample } from "../components/EggExample";
import { FilmPanel } from "../components/FilmPanel";
import { dataTypes, environments, homeFilm, type CollectionItem } from "../lib/homeMedia";
import { media } from "../lib/media";
import { selectBounties } from "../lib/marketplace";
import { useBounties } from "../lib/useBounties";

function Credit({ item }: { item: CollectionItem }) {
  return (
    <small className="credit">
      {item.source.startsWith("/bounty/") ? <Link to={item.source}>{item.credit} →</Link> :
        <a href={item.source} rel="noreferrer" target="_blank">{item.credit} ↗</a>}
      {item.license && <> · <a href={item.license.url}>{item.license.label}</a></>}
    </small>
  );
}

function DataGallery() {
  const [index, setIndex] = useState(0);
  const current = dataTypes[index];
  return (
    <section id="data" className="chapter" tabIndex={-1}>
      <div className="spread">
        <p className="micro">Data types</p>
        <h2>Choose the data your model needs.</h2>
      </div>
      <div className="spread gallery">
        <div className="selector" role="group" aria-label="Data types">
          {dataTypes.map((item, i) => <button key={item.title} onClick={() => setIndex(i)}
            aria-pressed={i === index} aria-controls="data-visual">
            <span className="micro">0{i + 1}</span>{item.title}
          </button>)}
        </div>
        <figure id="data-visual" aria-live="polite">
          <img src={current.src} alt={current.alt} loading="lazy" />
          <figcaption>
            <div><h3>{current.title}</h3><p>{current.description}</p></div>
            <Credit item={current} />
          </figcaption>
        </figure>
      </div>
      <p className="scope">Our testnet currently supports simulated SO-101 block stacking. The other methods show what we plan to support.</p>
    </section>
  );
}

function Requests() {
  const { entries, error, stackHash, retry } = useBounties();
  const featured = selectBounties(entries ?? [], { filter: "open", search: "", sort: "newest" }).slice(0, 3);
  const completed = !featured.length && entries?.find(({ id, bounty }) => id === 1n && bounty && bounty.payouts > 0);
  return (
    <section className="chapter requests" aria-label="Marketplace preview">
      <div className="spread">
        <p className="micro">Marketplace</p>
        <h2>Find a bounty.</h2>
      </div>
      <EggExample />
      {featured.length ? (
        <div className="bounty-grid">{featured.map((entry) => <BountyCard key={String(entry.id)} entry={entry} stackHash={stackHash} showImage={false} />)}</div>
      ) : completed ? (
        <>
          <p>There are no open requests right now. Explore a completed bounty and its accepted recordings.</p>
          <BountyCard entry={completed} stackHash={stackHash} showImage={false} />
        </>
      ) : (
        <div role="status" className="availability">
          {error ? <>Unable to load requests. <button onClick={retry}>Try again</button></> :
            !entries ? "Checking for open requests…" : "No open requests at the moment. Create a bounty or browse previous tasks."}
        </div>
      )}
      <Link to="/marketplace?filter=all" className="slab">View marketplace <span>→</span></Link>
    </section>
  );
}

export function Home() {
  return (
    <div className="home">
      <FilmPanel>
        <h1>Training data<br />for robots.</h1>
        <div>
          <p>Teams request demonstrations. Contributors record them and get paid when their work passes the checks.</p>
          <Link className="slab" to="/marketplace?filter=all">Explore bounties <span>→</span></Link>
        </div>
      </FilmPanel>
      <DataGallery />
      <section id="how" className="chapter" tabIndex={-1}>
        <div className="spread"><p className="micro">How it works</p><h2>From one task to a training dataset.</h2></div>
        <ol className="trio steps">
          <li><span className="micro">01 / Researcher</span><h3>Fund a task.</h3><p>Describe the movement, set the acceptance rules and fund a reward for each successful recording.</p><Link to="/create">Create a bounty →</Link></li>
          <li><span className="micro">02 / Contributor</span><h3>Show how it’s done.</h3><p>Choose an open bounty, check the instructions and upload a demonstration for evaluation.</p><Link to="/marketplace">Browse tasks →</Link></li>
          <li><span className="micro">03 / Evaluation</span><h3>Check and pay.</h3><p>The evaluator checks the recording. Accepted submissions earn a Stellar testnet payment and join the dataset.</p><Link to="/bounty/1">View an example →</Link></li>
        </ol>
      </section>
      <section className="chapter sample">
        <div>
          <p className="micro">Testnet example / Bounty 01</p>
          <h2>Two recordings. <span>One dataset.</span></h2>
          <p>See how the simulated arm stacks two blocks from different starting positions. The export includes three camera views, robot movements and a payment receipt for each accepted recording.</p>
          <a className="slab" download href={media.manifest}>Download sample manifest <span>↓</span></a>
        </div>
        <img loading="lazy" src={media.stacked} alt="The SO-101 releases the blue block on the green block in simulation" />
      </section>
      <section id="environments" className="chapter" tabIndex={-1}>
        <div className="spread">
          <p className="micro">Environments</p>
          <div><h2>Labs, homes and workplaces.</h2><p>Three settings where contributors could record everyday tasks.</p></div>
        </div>
        <div className="trio places">
          {environments.map((item) => <article key={item.title} className={item.portrait ? "portrait" : undefined}>
            <img src={item.src} alt={item.alt} loading="lazy" />
            <h3>{item.title}</h3><p>{item.description}</p>
            <Credit item={item} />
          </article>)}
        </div>
      </section>
      <Requests />
      <section className="cinema outro">
        <img className="backdrop" loading="lazy" src={homeFilm.closingPoster} alt="" />
        <div className="cinema-copy">
          <h2>What should<br />it learn?</h2>
          <div><p>Tell contributors what you need to see.</p>
            <Link to="/create" className="slab">Create a bounty <span>→</span></Link></div>
        </div>
      </section>
    </div>
  );
}
