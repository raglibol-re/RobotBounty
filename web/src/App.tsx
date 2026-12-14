import { BrowserRouter, Link, NavLink, Route, Routes } from "react-router-dom";
import { WalletProvider } from "./lib/wallet";
import { WalletBar, WalletWarnings } from "./components/WalletBar";
import { BountyList } from "./views/BountyList";
import { BountyDetail } from "./views/BountyDetail";
import { CreateBounty } from "./views/CreateBounty";
import { accountUrl, config } from "./config";

export function App() {
  return (
    <WalletProvider>
      <BrowserRouter>
        <header>
          <Link to="/" className="brand">
            <img src="/logo.png" alt="RobotBounty" height={32} />
            <span className="badge">testnet</span>
          </Link>
          <nav>
            <NavLink to="/" end>
              Bounties
            </NavLink>
            <NavLink to="/create">Create bounty</NavLink>
          </nav>
          <WalletBar />
        </header>
        <main>
          <WalletWarnings />
          <Routes>
            <Route path="/" element={<BountyList />} />
            <Route path="/create" element={<CreateBounty />} />
            <Route path="/bounty/:id" element={<BountyDetail />} />
            <Route path="*" element={<p>Page not found.</p>} />
          </Routes>
        </main>
        <footer>
          Stellar testnet only. Contract{" "}
          <a href={accountUrl(config.contractId)} target="_blank" rel="noreferrer">
            {config.contractId}
          </a>
          {" · "}
          <a href="https://github.com/raglibol-re/RobotBounty" target="_blank" rel="noreferrer">
            Source
          </a>
        </footer>
      </BrowserRouter>
    </WalletProvider>
  );
}
