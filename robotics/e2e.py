"""Full RobotBounty run on testnet through the evaluator's HTTP API.

Creates fresh accounts and a test USDC asset, opens and funds a bounty that names the running
evaluator, uploads one valid demonstration, uploads it again, waits for the deadline, refunds
the rest, and writes a Markdown receipt with stellar.expert links.
"""

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys
import time

import requests
from stellar_sdk import Asset, Keypair, SorobanServer, scval, xdr

from . import testnet


# Same canonical form as robotics/stacking.py, without importing MuJoCo.
TASK = json.loads((Path(__file__).resolve().parent / "stack-task.json").read_text())
TERMS_HASH = hashlib.sha256(
    (json.dumps(TASK, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n").encode()
).hexdigest()
UNIT = 10_000_000
REWARD = 1 * UNIT
BUDGET = 3 * UNIT
FRIENDBOT = "https://friendbot.stellar.org"
# Preview deployments on Vercel are protected; this header lets the script through.
HEADERS = (
    {"x-vercel-protection-bypass": os.environ["VERCEL_PROTECTION_BYPASS"]}
    if os.environ.get("VERCEL_PROTECTION_BYPASS") else {}
)


class Failed(RuntimeError):
    pass


def step(message):
    print(f"== {message}", flush=True)


def expect(condition, message):
    if not condition:
        raise Failed(message)


def evaluator_health(url):
    try:
        response = requests.get(f"{url}/health", headers=HEADERS, timeout=30)
        body = response.json()
    except (requests.RequestException, ValueError) as error:
        raise Failed(f"Evaluator at {url} is not reachable: {error}") from error
    expect(response.ok and body.get("ok"), f"Evaluator at {url} is not ready: {body}")
    return body


def upload(url, bounty, contributor, payload):
    response = requests.post(
        f"{url}/submissions",
        data={"bounty_id": str(bounty), "contributor": contributor},
        files={"file": ("submission.json", payload, "application/json")},
        headers=HEADERS,
        timeout=120,
    )
    try:
        body = response.json()
    except ValueError as error:
        raise Failed(f"Evaluator answered HTTP {response.status_code} without JSON.") from error
    expect(response.ok, f"Evaluator answered HTTP {response.status_code}: {body}")
    return body


def provision(server):
    issuer, requester, contributor = (Keypair.random() for _ in range(3))
    for account in (issuer, requester, contributor):
        requests.get(FRIENDBOT, params={"addr": account.public_key}, timeout=60).raise_for_status()
    asset = Asset("USDC", issuer.public_key)
    token = asset.contract_id(testnet.NETWORK)
    deploy = testnet.builder(server, issuer).append_create_stellar_asset_contract_from_asset_op(asset)
    testnet.submit(server, testnet.signed(server, deploy, issuer))
    for account in (requester, contributor):
        trust = testnet.builder(server, account).append_change_trust_op(asset)
        testnet.submit(server, testnet.signed(server, trust, account, soroban=False))
    mint = testnet.call(server, token, issuer, "mint", [scval.to_address(requester.public_key), scval.to_int128(BUDGET)])
    testnet.submit(server, mint)
    return issuer, requester, contributor, token


def refund_after(server, contract, requester, bounty, deadline):
    # Ledger close time trails the wall clock by a few seconds, so retry until refund opens.
    for attempt in range(10):
        wait = deadline + 10 - time.time()
        if wait > 0:
            print(f"   waiting {int(wait)} s for the deadline", flush=True)
            time.sleep(wait)
        try:
            return testnet.submit(server, testnet.call(server, contract, requester, "refund", [scval.to_uint64(bounty)]))
        except Exception as error:
            if "Error(Contract, #8)" not in str(error) or attempt == 9:
                raise
            deadline = int(time.time())
    raise Failed("Refund did not open after the deadline.")


def receipt(path, facts):
    tx = lambda h: f"{testnet.EXPLORER}/tx/{h}"  # noqa: E731
    acct = lambda a: f"{testnet.EXPLORER}/{'contract' if a.startswith('C') else 'account'}/{a}"  # noqa: E731
    lines = [
        "# D3 end-to-end run",
        "",
        f"`scripts/e2e-demo.sh` ran on {facts['date']} against the evaluator at `{facts['evaluator_url']}`.",
        "Every link opens the transaction or account on stellar.expert (testnet).",
        "",
        f"- [Bounty {facts['bounty']} on the RobotBounty contract]({acct(facts['contract'])})",
        f"- [Bounty created]({tx(facts['create'])}) with a reward of 1 and a budget of 3 test USDC",
        f"- [Bounty funded]({tx(facts['fund'])}) with 3 test USDC",
        f"- [Demonstration accepted and paid]({tx(facts['payout'])}): submission `{facts['submission_id']}`",
        f"- Same file uploaded again: evaluator answered `{facts['duplicate']['status']}`"
        f" ({facts['duplicate']['reason']}), no second payout",
        f"- [Remaining 2 test USDC refunded after the deadline]({tx(facts['refund'])})",
        "",
        "Final contract state: funded 3, paid 1 to 1 submission, refunded 2. Contributor balance: 1 test USDC.",
        "",
        "Accounts created for this run:",
        "",
        f"- [Requester]({acct(facts['requester'])})",
        f"- [Contributor]({acct(facts['contributor'])})",
        f"- [Evaluator]({acct(facts['evaluator'])}) (the hosted evaluator's key)",
        f"- [Test USDC asset contract]({acct(facts['token'])}), issued by [this account]({acct(facts['issuer'])})",
        "",
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--evaluator-url", required=True)
    parser.add_argument("--contract", default=testnet.DEFAULT_CONTRACT)
    parser.add_argument("--deadline-seconds", type=int, default=180)
    parser.add_argument("--out", type=Path, default=Path("docs/evidence/d3-run.md"))
    args = parser.parse_args()
    url = args.evaluator_url.rstrip("/")

    try:
        step(f"Evaluator {url}")
        health = evaluator_health(url)
        evaluator = health["evaluator"]
        expect(health["contract"] == args.contract,
               f"Evaluator pays through {health['contract']}, not {args.contract}.")
        expect(health["terms_hash"] == TERMS_HASH, "Evaluator checks a different task than robotics/stack-task.json.")
        print(f"   evaluator address {evaluator}", flush=True)

        # The evaluator generates the example itself: MuJoCo replays are not bit-identical across
        # platforms, so a file recorded on another machine can fail the evaluator's replay check.
        step("Download a scripted demonstration from the evaluator")
        response = requests.get(f"{url}/sample", params={"variant": "near"}, headers=HEADERS, timeout=120)
        expect(response.ok, f"Evaluator could not produce a sample: HTTP {response.status_code}")
        payload = response.content
        submission_id = hashlib.sha256(payload).hexdigest()
        print(f"   submission id {submission_id}", flush=True)

        with SorobanServer(testnet.RPC) as server:
            step("Create accounts with Friendbot and issue test USDC")
            issuer, requester, contributor, token = provision(server)

            step("Create and fund a bounty")
            deadline = int(time.time()) + args.deadline_seconds
            created = testnet.submit(server, testnet.call(server, args.contract, requester, "create_bounty", [
                scval.to_address(requester.public_key), scval.to_address(evaluator), scval.to_address(token),
                scval.to_int128(REWARD), scval.to_int128(BUDGET), scval.to_uint64(deadline),
                scval.to_bytes(bytes.fromhex(TERMS_HASH)),
            ]))
            bounty = scval.from_uint64(testnet.returned(created))
            funded = testnet.submit(server, testnet.call(
                server, args.contract, requester, "fund", [scval.to_uint64(bounty), scval.to_int128(BUDGET)]))
            print(f"   bounty {bounty}, deadline {datetime.fromtimestamp(deadline, timezone.utc):%H:%M:%S} UTC",
                  flush=True)

            step("Upload the demonstration to the evaluator")
            first = upload(url, bounty, contributor.public_key, payload)
            print(f"   {first}", flush=True)
            expect(first.get("status") == "accepted" and first.get("tx_hash"), f"Expected a payout, got {first}")
            expect(first["submission_id"] == submission_id, "Evaluator computed a different submission id.")
            paid_to = testnet.read(args.contract, "get_payout",
                                   [scval.to_uint64(bounty), scval.to_bytes(bytes.fromhex(submission_id))])
            expect(paid_to.type != xdr.SCValType.SCV_VOID and testnet.address(paid_to) == contributor.public_key,
                   "get_payout does not show the contributor.")

            step("Upload the same file again")
            second = upload(url, bounty, contributor.public_key, payload)
            print(f"   {second}", flush=True)
            expect(second.get("status") == "duplicate" and not second.get("tx_hash"),
                   f"Expected a duplicate rejection, got {second}")

            step("Wait for the deadline and refund the rest")
            refunded = refund_after(server, args.contract, requester, bounty, deadline)

            state = testnet.get_bounty(args.contract, bounty)
            balance = scval.from_int128(testnet.read(token, "balance", [scval.to_address(contributor.public_key)]))
            expect(scval.from_uint32(state["payouts"]) == 1, "Expected exactly one payout.")
            expect(scval.from_int128(state["refunded"]) == BUDGET - REWARD, "Unexpected refund amount.")
            expect(balance == REWARD, f"Contributor holds {balance} stroops instead of {REWARD}.")
    except (Failed, requests.RequestException, RuntimeError) as error:
        sys.exit(f"E2E demo failed: {error}")

    facts = {
        "date": datetime.now(timezone.utc).strftime("%B %d, %Y %H:%M UTC"), "evaluator_url": url,
        "contract": args.contract, "bounty": bounty, "create": created.transaction_hash,
        "fund": funded.transaction_hash, "payout": first["tx_hash"], "submission_id": submission_id,
        "duplicate": second, "refund": refunded.transaction_hash, "requester": requester.public_key,
        "contributor": contributor.public_key, "evaluator": evaluator, "token": token,
        "issuer": issuer.public_key,
    }
    receipt(args.out, facts)
    step("Done")
    print(args.out.read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
