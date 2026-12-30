import { Wordmark } from "./components/Wordmark";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useParams } from "react-router-dom";
import { WalletProvider } from "./lib/wallet";
import { BountyList } from "./views/BountyList";
import { BountyDetail } from "./views/BountyDetail";
import { CreateBounty } from "./views/CreateBounty";
import { Home } from "./views/Home";
import { accountUrl, config } from "./config";

import { egg } from "./demo/egg";

const EggDemo = lazy(() => import("./demo/EggDemo"));

function RoutePosition() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const section = hash && document.getElementById(hash.slice(1));
    if (section) section.scrollIntoView();
    else window.scrollTo(0, 0);
    (section || document.querySelector<HTMLElement>("#main-content"))?.focus({ preventScroll: true });
  }, [pathname, hash]);
  return null;
}

function SelectedBounty() {
  const { id } = useParams();
  return <BountyDetail key={id} />;
}

function Header() {
  const { pathname } = useLocation();
  const home = pathname === "/";
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <header className={`masthead${home ? " overlay" : ""}${open ? " expanded" : ""}`}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") { setOpen(false); menu.current?.focus(); }
      }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    >
      <Link to="/" className="brand" onClick={() => setOpen(false)}><Wordmark /></Link>
      <button ref={menu} className="menu-toggle micro" aria-controls="primary" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Close" : "Menu"}
      </button>
      <nav id="primary" aria-label="Main navigation" onClick={() => setOpen(false)}>
        {home ? <>
          <Link to="/#data">Data types</Link>
          <Link to="/#how">How it works</Link>
          <Link to="/#environments">Environments</Link>
          <Link to={egg.brief}>Egg demo</Link>
        </> : <Link to="/">Home</Link>}
        <NavLink to="/marketplace">Marketplace</NavLink>
        <NavLink to="/my-bounties">My bounties</NavLink>
        <NavLink to="/create" className="create-link">Create bounty</NavLink>
      </nav>
      <span className="chain-label micro">Stellar testnet</span>
    </header>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <div className="rb">
        <Routes>
          <Route path="/demo/*" element={<Suspense fallback={<p role="status">Loading egg demo…</p>}><EggDemo /></Suspense>} />
          <Route path="*" element={<WalletProvider><Platform /></WalletProvider>} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

function Platform() {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <main id="main-content" tabIndex={-1}>
        <RoutePosition />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/marketplace" element={<BountyList />} />
          <Route path="/my-bounties" element={<BountyList personal />} />
          <Route path="/create" element={<CreateBounty />} />
          <Route path="/bounty/:id" element={<SelectedBounty />} />
          <Route path="*" element={<section className="wrap page"><h1>Page not found</h1><p><Link to="/marketplace">Browse bounties →</Link></p></section>} />
        </Routes>
      </main>
      <footer className="colophon">
        <Link to="/" className="brand"><Wordmark /></Link>
        <div><h2 className="micro">Platform</h2>
          <Link to="/#data">Data types</Link><Link to="/#how">How it works</Link><Link to="/#environments">Environments</Link><Link to={egg.brief}>Egg demo</Link>
        </div>
        <div><h2 className="micro">Bounties</h2>
          <Link to="/marketplace">Marketplace</Link><Link to="/my-bounties">My bounties</Link><Link to="/create">Create bounty</Link>
        </div>
        <div><h2 className="micro">Stellar testnet</h2>
          <Link to="/bounty/1">Sample bounty</Link>
          <a href={accountUrl(config.contractId)} target="_blank" rel="noreferrer">Testnet contract ↗</a>
          <a href="https://github.com/raglibol-re/RobotBounty" target="_blank" rel="noreferrer">Source ↗</a>
        </div>
      </footer>
    </>
  );
}
