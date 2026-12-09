# RobotBounty

A marketplace where robotics teams fund the training data they need. Researchers post a bounty for
demonstrations, contributors submit them, an off-chain evaluator checks them, and every accepted
submission is paid exactly once from the bounty budget. Stellar is the settlement layer (USDC, no
custom token). Data and evaluation stay off-chain.

## D1: Bounty contract (Soroban, testnet)

`contracts/bounty` holds many bounties in one contract.

| Function | Who signs | What it does |
|---|---|---|
| `create_bounty(requester, evaluator, token, reward, budget, deadline, terms_hash)` | requester | Creates a bounty and returns its id. `terms_hash` is the SHA-256 of task description and license terms. |
| `fund(bounty_id, amount)` | requester | Moves tokens into the contract. Total funding can never exceed the budget. |
| `release(bounty_id, submission_id, contributor)` | evaluator | Pays `reward` for one accepted submission. `submission_id` is a 32-byte hash. |
| `refund(bounty_id)` | requester | After the deadline, returns everything funded but not paid out. |
| `get_bounty(bounty_id)` / `get_payout(bounty_id, submission_id)` | anyone | Read state; `get_payout` links a submission to the contributor it paid. |

Rules enforced by the contract, each covered by unit tests:

- Only the evaluator can release a payout.
- Each submission id is paid at most once per bounty.
- Payouts never exceed the budget or the funded amount.
- Releases only before the deadline, refunds only after it, and a refund happens once.

Every state change emits an event (`bounty_created`, `bounty_funded`, `submission_paid`,
`bounty_refunded`), so stellar.expert shows the full history of a bounty.

### Interface for the evaluator (D2)

The evaluator computes `submission_id` as the SHA-256 of the canonical submission file and calls
`release` with it. The contract rejects a second payout for the same id; detecting near-duplicates
with different bytes is the evaluator's job.

## SO-101 simulator prototype

The [robotics setup](robotics/README.md) runs a MuJoCo pick-and-place scene with keyboard or SO-101
leader control and records local LeRobot episodes.

The [D2 stacking example](robotics/D2.md) runs a sample bounty on Stellar testnet. Its evaluator
replays submissions in MuJoCo and exports paid demonstrations as a LeRobot dataset with a payout manifest.

## Run the tests

```bash
cargo test
```

`rust-toolchain.toml` pins Rust 1.91, which rustup installs on first use. `soroban-sdk` is pinned to 29.0.1.

## Run the testnet demo

Requires the [Stellar CLI](https://developers.stellar.org/docs/tools/cli/stellar-cli) and the
`wasm32v1-none` target (installed with the toolchain).

```bash
./scripts/testnet-demo.sh
```

The script creates test accounts with Friendbot, issues a test USDC asset, deploys the contract and
runs a full bounty: create, fund, two payouts, a rejected duplicate, and a refund after the deadline.
It ends with the stellar.expert link to the contract.

## Out of scope

Mainnet and real money, real robots, multiple or decentralized evaluators, dispute resolution,
reputation, hosting large datasets, a custom token.
