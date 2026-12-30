# Evaluator HTTP API

The web app never sends a demonstration to the contract. It uploads it to the evaluator, which
replays it, decides, and pays accepted submissions by calling `release` on the bounty contract.

`robotics/http_api.py` puts this HTTP interface in front of the D2 stacking evaluator
(`robotics.d2.accept`) without changing it. The same code runs locally and as the Vercel
function behind `/api`. Another evaluator can replace it by serving the same two routes; the web
app then only needs a different `VITE_EVALUATOR_URL`.

## `GET /health`

```json
{
  "ok": true,
  "evaluator": "G...",
  "contract": "CDHZXLCAPTHWXT34MMVXXLJKS66ELNA5YHWER7H565523LOEN2KAANRL",
  "terms_hash": "65bedceb9bc7e19919cc5bac367db63eb4cfe04c2bdc77acd1e5d43d48b9b0da",
  "max_bytes": 1000000
}
```

`evaluator` is the address a bounty must name as its evaluator, because only that key can sign
`release`. `terms_hash` is the task this evaluator verifies. The web app prefills both when a
requester creates a bounty. Returns 503 if the evaluator key is not configured.

## `GET /sample?variant=near|far`

Returns a scripted example demonstration for the stacking task as a downloadable file
(`stacking-example.json`). The evaluator generates it on its own machine, so the file passes its
replay check. The web app links to it so reviewers can try the flow without recording anything.
The same variant always produces the same file, so each example can be paid once per bounty.

MuJoCo replays are not bit-identical across platforms. A file generated on Windows or macOS can
fail the replay check of an evaluator running on Linux (for example on Vercel) with
"Observation disagrees with replay". See [the limitation in the README](../README.md#known-limitations).

## `POST /submissions`

`multipart/form-data` with three fields:

| Field | Value |
|---|---|
| `file` | The demonstration: canonical submission JSON, at most 1,000,000 bytes ([format](../robotics/D2.md#task-and-submission)) |
| `bounty_id` | Bounty id (u64) |
| `contributor` | Stellar account (`G...`) that receives the reward. It needs a trustline for the bounty's token. |

Every decision returns HTTP 200:

```json
{
  "submission_id": "<hex sha256 of the file>",
  "status": "accepted" | "rejected" | "duplicate",
  "reason": "<why, for rejected and duplicate>",
  "tx_hash": "<payout transaction, for accepted>"
}
```

- `accepted`: the replay passed and the evaluator paid the reward. `tx_hash` links to the payout.
- `rejected`: the file is malformed, fails the task, the bounty does not exist, names a different
  evaluator or task, its deadline has passed, or it has no funded budget left.
- `duplicate`: this exact file was already paid in this bounty. The evaluator checks its own
  records and `get_payout` on-chain. The contract would refuse the payout anyway (`AlreadyPaid`).

Other status codes: 400 for a missing or malformed field, 413 for an oversized upload, 503 if the
evaluator key is missing, and 502 if Stellar could not be reached. These carry `{"error": "..."}`.

`submission_id` is the SHA-256 of the exact uploaded bytes. The web app computes it in the browser
before uploading, so the contributor can check it against the response and against
`get_payout(bounty_id, submission_id)`.

## Configuration

| Variable | Meaning |
|---|---|
| `EVALUATOR_SECRET` | Secret key of the evaluator account (testnet). Server-side only. |
| `ROBOTBOUNTY_CONTRACT` | Bounty contract, must match the web app's `VITE_CONTRACT_ID`. Defaults to the current testnet deployment `CDHZXLCA…AANRL`. |
| `ROBOTBOUNTY_DB` | SQLite file for payout records, defaults to the system temp folder. |
| `ALLOWED_ORIGINS` | Comma-separated origins that may call the API from another domain (CORS). |

On Vercel the SQLite file lives in the function's temporary storage and does not survive
between instances. Exact duplicates are still caught by the on-chain `get_payout` check and by
the contract itself. Run the evaluator as a long-lived service to keep its records, as
`python -m robotics.d2 export` needs them to build the dataset.

## Run locally

```sh
export EVALUATOR_SECRET=S...   # testnet only
python -m robotics.http_api --port 8787
```

The Vite dev server forwards `/api/*` to this port.
