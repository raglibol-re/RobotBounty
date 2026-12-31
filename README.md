<h1 align="center">
  <img src="docs/logo.png" alt="RobotBounty" width="480">
</h1>

<p align="center">
  <b>Bounties for robot training data, paid in USDC on Stellar.</b><br>
  <a href="https://robotbounty.vercel.app">Live demo</a> ·
  <a href="docs/evidence/d3-run.md">Testnet run</a> ·
  <a href="docs/evaluator-api.md">Evaluator API</a>
</p>

## Live demo

**https://robotbounty.vercel.app** (Stellar testnet, needs a [Stellar wallet](#supported-wallets))

A [recorded end-to-end run](docs/evidence/d3-run.md) links every transaction on stellar.expert.

## What it is

RobotBounty is a marketplace where robotics teams fund the training data they need. A researcher
posts a bounty for demonstrations of a task and locks the budget in a Soroban contract.
Contributors upload demonstrations to an off-chain evaluator, which replays each one in
simulation and pays every accepted submission exactly once, in USDC, from the bounty budget.
After the deadline the researcher takes back whatever was not paid out. Data and evaluation stay
off-chain; Stellar is the settlement layer.

```mermaid
flowchart LR
    R[Requester<br/>robotics team] -->|create, fund, refund| W[Web app]
    C[Contributor] -->|upload demonstration| W
    W -->|signed with the wallet| K[(Bounty contract<br/>Soroban, testnet)]
    W -->|file, bounty id, payout address| E[Evaluator<br/>MuJoCo replay]
    E -->|release: pay accepted submission| K
    K -->|USDC| C
```

| Part | Where | What |
|---|---|---|
| D1: bounty contract | [`contracts/bounty`](contracts/bounty) | Escrow, one payout per submission, refunds after the deadline |
| D2: robotics task and evaluator | [`robotics`](robotics) | SO-101 stacking task, submission format, replay check, dataset export ([details](robotics/D2.md)) |
| D3: web app, evaluator API, demo | [`web`](web), [`robotics/http_api.py`](robotics/http_api.py), [`scripts/e2e-demo.sh`](scripts/e2e-demo.sh) | This README, [evaluator API](docs/evaluator-api.md), [demo video script](docs/demo-video-script.md) |

Evidence for each deliverable: [D1](docs/evidence/d1.md), [D2](docs/evidence/d2.md), [D3](docs/evidence/d3.md).

## Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| [Rust](https://rustup.rs/) | 1.91 (pinned in `rust-toolchain.toml`, installed by rustup) | Contract tests and build |
| [Stellar CLI](https://developers.stellar.org/docs/tools/cli/stellar-cli) | 28 or newer | Deploying the contract, generating bindings |
| [Node.js](https://nodejs.org/) | 24 | Web app |
| [Python](https://www.python.org/) | 3.12 | Evaluator and end-to-end demo |
| A [Stellar wallet](#supported-wallets) | current version, set to **Testnet** | Using the web app |

Everything runs on Stellar testnet. No real money is involved.

## Quickstart

### 1. Contract tests

```sh
cargo test
```

### 2. Contract

The web app uses the deployed contract
`CDHZXLCAPTHWXT34MMVXXLJKS66ELNA5YHWER7H565523LOEN2KAANRL`. To deploy your own
instance, run `./scripts/testnet-demo.sh` (deploys and exercises it) or:

```sh
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/robotbounty_bounty.wasm \
  --source <your-key> --network testnet \
  -- --token CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
```

`--token` is the only token the new contract accepts, here Circle's testnet USDC. The first deployment
from November 29, 2026, `CD2VMQV3VZ5LWNQ3AAFNKZK3H2Y55GE4APETMNDZSDG2PLTLCWBD6FBI`, is still
used by the D2 and D3 evidence runs. It accepts any token.

Then set the new id as `VITE_CONTRACT_ID` and `ROBOTBOUNTY_CONTRACT` below and regenerate the
bindings with `stellar contract bindings typescript --network testnet --contract-id <id>
--output-dir web/packages/bounty --overwrite`.

### 3. Evaluator

```sh
python3.12 -m venv robotics/.venv
source robotics/.venv/bin/activate          # Windows: robotics\.venv\Scripts\activate
pip install -r robotics/requirements-evaluator.txt
python robotics/fetch_assets.py             # pinned SO-101 model, about 18 MB

stellar keys generate evaluator --network testnet --fund
export EVALUATOR_SECRET=$(stellar keys secret evaluator)
export ROBOTBOUNTY_CONTRACT=CDHZXLCAPTHWXT34MMVXXLJKS66ELNA5YHWER7H565523LOEN2KAANRL
python -m robotics.http_api                 # http://127.0.0.1:8787
```

The evaluator signs payouts with this key, so bounties must name its address as their evaluator.
The web app reads the address from `GET /health` and fills it in. The full recording toolchain
(teleoperation, LeRobot export) is described in [robotics/README.md](robotics/README.md).

### 4. Web app

```sh
cd web
cp .env.example .env      # leave EVALUATOR_SECRET empty here, it is only for deployment
npm install
npm test                  # unit tests
npm run dev               # http://localhost:5173, /api is forwarded to the evaluator
```

`SMOKE_EVALUATOR_URL=http://127.0.0.1:8787 npm test` additionally runs a smoke test of the app's
contract and evaluator code against testnet.

### 5. End-to-end demo

With the evaluator running:

```sh
./scripts/e2e-demo.sh
```

The script creates fresh accounts with Friendbot, buys test USDC on the testnet exchange, creates and funds a
bounty that names the evaluator, uploads a demonstration (accepted and paid), uploads it again
(rejected as duplicate), waits for the deadline (about 3 minutes) and refunds the rest. It
writes every stellar.expert link to [`docs/evidence/d3-run.md`](docs/evidence/d3-run.md). Each
run uses new accounts and a new bounty, so it can be repeated. Point it at a deployed evaluator
with `EVALUATOR_URL=https://<host>/api`. The script needs only `stellar-sdk` and `requests`.

## Supported wallets

**Connect wallet** offers these wallets. Extensions that are not installed show an install link.

| Wallet | Runs as |
|---|---|
| [Varial](https://varialwallet.com/) (formerly Freighter) | browser extension |
| [xBull](https://xbull.app/) | extension or web wallet |
| [Albedo](https://albedo.link/) | web wallet, nothing to install |
| [Rabet](https://rabet.io/) | browser extension |
| [Hana](https://hanawallet.io/) | browser extension |

The list lives in [`web/src/lib/wallets.ts`](web/src/lib/wallets.ts) and uses the modules of
[Stellar Wallets Kit](https://github.com/Creit-Tech/Stellar-Wallets-Kit). MetaMask and LOBSTR are
left out because their modules cannot sign for a chosen testnet. WalletConnect is
[planned](docs/walletconnect.md).

## Get test USDC

The web app uses Circle's testnet USDC
(`USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, contract
`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`).

1. In your wallet, switch the network to **Testnet** and fund the account with Friendbot (the web
   app shows a link when the account does not exist yet).
2. Add the trustline: in your wallet (in Varial under **Manage assets → Add an asset**), search for `USDC` and
   pick the asset issued by `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`.
3. Get test USDC at [faucet.circle.com](https://faucet.circle.com/): choose **Stellar Testnet**
   and paste your address.

Contributors need the trustline too, otherwise the payout to them fails.

## Walk through a bounty in the web app

As the requester:

1. Open **My bounties**, press **Connect wallet** and pick yours. **Create bounty** then shows your address and your XLM
   and USDC balance. A warning appears if the trustline is missing or, where the wallet reports
   its network, if it is not on testnet.
2. Open **Create bounty**. Keep the **SO-101 stacking v1** terms (the task the hosted evaluator
   verifies) and note the terms hash shown below them. Enter a reward (for example 1 USDC), a
   budget (for example 3 USDC) and a deadline. The evaluator address is already filled in.
3. Press **Create bounty** and confirm in your wallet. The page links the transaction and opens
   the new bounty.
4. In the **Requester** panel, press **Fund** and confirm. Funded, paid out and remaining amounts
   update from the contract.

As the contributor (any account, also the same one):

5. On the bounty page, download the **near layout** example from the evaluator.
6. Choose the file under **Submit a demonstration**. The page shows its submission ID, the
   SHA-256 of the file, before anything is uploaded.
7. Press **Upload to evaluator**. After a few seconds the result appears: **Accepted and paid**,
   with a link to the payout on stellar.expert. The paid-out amount and the submission count on
   the page go up.
8. Upload the same file again. The evaluator answers **Duplicate: … was already paid**, and no
   second payout happens. **Check payout** with the submission ID shows who was paid.

Back as the requester:

9. After the deadline the bounty shows **expired** and **Refund remaining budget** becomes active.
   Press it and confirm; the rest of the budget returns to your wallet.

## Deploy on Vercel

The Vercel project uses `web/` as its root directory (framework preset Vite). `web/vercel.json`
sets the build command, which first bundles the evaluator into the Python functions under
`web/api/` and then builds the app into `dist/`, and rewrites all non-API paths to `index.html`
so links like `/bounty/3` survive a reload.

Set these variables for Production and Preview, for example with `vercel env add`:

| Variable | Value |
|---|---|
| `VITE_CONTRACT_ID` | Bounty contract id |
| `ROBOTBOUNTY_CONTRACT` | The same id, for the evaluator |
| `VITE_RPC_URL` | `https://soroban-testnet.stellar.org` |
| `VITE_NETWORK_PASSPHRASE` | `Test SDF Network ; September 2015` |
| `VITE_USDC_CONTRACT` | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| `VITE_EVALUATOR_URL` | `/api` |
| `EVALUATOR_SECRET` | Evaluator secret key, as a sensitive variable. Server-side only, never `VITE_`. |

`VITE_` values end up in the browser bundle. After a build,
`grep -rE "S[A-Z2-7]{55}" web/dist` must find nothing.

To use an evaluator hosted elsewhere, set `VITE_EVALUATOR_URL` to its base URL and allow the
web app's domain in that evaluator's `ALLOWED_ORIGINS`.

## Logo and colours

The source logo is [`docs/RobotBounty_Logo.jpeg`](docs/RobotBounty_Logo.jpeg). The web app
uses a cropped, transparent copy (`web/public/logo.png`) in the header, and the gripper with the
diamond as favicon and app icon (`web/public/favicon.ico`, `icon-192.png`, `icon-512.png`,
`apple-touch-icon.png`). Its stylesheet takes the colours from the logo:

| Name | Value | Used for |
|---|---|---|
| Navy | `#0b1324` | Text, headings, active tab |
| Blue | `#0443f6` | Buttons, links, header line |
| Light blue | `#b1dcfd` | Focus rings, info borders |

## Contract reference

`contracts/bounty` holds many bounties in one contract.

| Function | Who signs | What it does |
|---|---|---|
| `__constructor(token)` | deployer | Sets the one token all bounties are paid in. It cannot be changed later. |
| `create_bounty(requester, evaluator, token, reward, budget, deadline, terms_hash)` | requester | Creates a bounty and returns its id. `token` must be the contract's token. `terms_hash` is the SHA-256 of the canonical task terms. |
| `fund(bounty_id, amount)` | requester | Moves tokens into the contract before the deadline. Total funding can never exceed the budget. |
| `release(bounty_id, submission_id, contributor)` | evaluator | Pays `reward` for one accepted submission. `submission_id` is the SHA-256 of the submission file. |
| `refund(bounty_id)` | requester | After the deadline, returns everything funded but not paid out. |
| `get_bounty(bounty_id)` / `get_payout(bounty_id, submission_id)` / `get_token()` | anyone | Read state; `get_payout` links a submission to the contributor it paid. |

The contract enforces, with unit tests for each rule: bounties use only the contract's token
(`TokenNotAllowed`); only the evaluator can release; each
submission id is paid at most once per bounty (`AlreadyPaid`); payouts never exceed the budget or
the funded amount; releases happen only before the deadline, refunds only after it, and once.
Every state change emits an event (`bounty_created`, `bounty_funded`, `submission_paid`,
`bounty_refunded`).

Bounties and payout records stay live in storage until 30 days after the deadline, as far as the
network's maximum lifetime allows. After that they are archived, not deleted.

**Terms hash.** The terms are a JSON document, hashed in canonical form: keys sorted, no spaces,
non-ASCII escaped, one trailing newline, the same as Python's
`json.dumps(doc, sort_keys=True, separators=(",", ":")) + "\n"`. The stacking task's terms are
[`robotics/stack-task.json`](robotics/stack-task.json), hash
`65bedceb9bc7e19919cc5bac367db63eb4cfe04c2bdc77acd1e5d43d48b9b0da`. Custom terms in the web
app are `{"license": "...", "task": "..."}`.

## Known limitations

- **Bounty list.** The contract has no list or count of bounties. The web app reads ids from 0
  upwards until `get_bounty` reports `BountyNotFound`. This is fine for a testnet demo but slows
  down with many bounties.
- **History.** The activity list comes from contract events, which the public RPC keeps for
  about a week. Amounts and counts always come from the contract state.
- **Task text.** Only the terms hash is on-chain. The web app shows the task text for the
  stacking task it knows; custom terms show only their hash.
- **One task, one evaluator.** The hosted evaluator verifies only the SO-101 stacking task and
  signs with one key. Bounties with custom terms can be created and funded but its evaluator
  rejects their submissions.
- **Replay across platforms.** The evaluator compares the submitted observations with its own
  MuJoCo replay at a tolerance of 0.5 mm. Replays differ slightly between operating systems, so
  a demonstration generated on Windows was rejected by the evaluator on Vercel (Linux) at frame
  73. The example files the evaluator serves are generated on its own platform and pass.
- **Upload size.** Submissions are limited to 1 MB by the evaluator, below Vercel's 4.5 MB
  request limit. The web app refuses larger files before uploading.
- **Evaluator records on Vercel.** The hosted evaluator keeps its payout records in temporary
  function storage. Duplicates are still caught on-chain (`get_payout`, `AlreadyPaid`), but the
  dataset export (`python -m robotics.d2 export`) needs a long-running evaluator with a
  persistent database.

## Out of scope

Mainnet and real money, real robots, quality scoring beyond the published acceptance rules,
multiple or decentralized evaluators, dispute resolution, reputation, hosting large datasets,
user accounts other than the wallet, a custom token.

## Researcher feedback

For our first interview, we spoke with **Muayad Chalabi**, a robotics researcher with a background at Fraunhofer EMFT and TUM. He has built simulated manipulation datasets himself and shared an early handheld gripper prototype for collecting demonstrations. We followed up with **Alba María Téllez Fernández**, a robotics startup founder and embodied AI researcher and engineer whose work spans simulation, robot learning, and warehouse automation. We wanted her perspective on when an applied robotics team could use demonstrations collected outside its own setup.

**Muayad’s interview identified a practical barrier to participation.** A marketplace that requires contributors to own a robot starts with a limited pool of collectors. Muayad shared an early Universal Manipulation Interface (UMI) prototype, a handheld gripper for recording manipulation demonstrations, with an estimated hardware cost of around €25. This suggested a pilot for RobotBounty. We could sponsor and ship standardized kits to a small group of contributors, then pay them separately for recordings that meet a buyer’s requirements.

**Our conversation with Alba helped frame what the pilot would need to establish.** We discussed when teams collect data in-house and whether recordings from a shared gripper setup could serve a team training on its own robot. Before distributing kits, the next step would be to agree on one task and have a prospective buyer assess a small sample. The prototype cost is an initial estimate. The pilot would measure the full cost per usable episode, including setup, shipping, and review.
