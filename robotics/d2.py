"""Replay, pay, and export RobotBounty stacking submissions."""

import argparse
from contextlib import ExitStack, closing
import os
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory

from stellar_sdk import Keypair, SorobanServer, StrKey, TransactionEnvelope, scval, xdr

from . import testnet
from .stacking import MAX_BYTES, SPEC, TERMS_HASH, Rejected, Stacking, canonical, digest, evaluate, rollout, sample
from .teleop import Recorder


class Duplicate(Rejected):
    pass


def database(path):
    db = sqlite3.connect(path)
    db.execute("""
        CREATE TABLE IF NOT EXISTS submission (
            contract TEXT NOT NULL, bounty TEXT NOT NULL, id TEXT NOT NULL,
            contributor TEXT NOT NULL, payload BLOB NOT NULL,
            envelope TEXT NOT NULL, transaction_hash TEXT,
            PRIMARY KEY (contract, bounty, id)
        )
    """)
    return db


def load_submission(path):
    with path.open("rb") as file:
        return file.read(MAX_BYTES + 1)


def check_bounty(contract, bounty):
    if not StrKey.is_valid_contract(contract):
        raise Rejected("Invalid Stellar contract address.")
    if not 0 <= bounty < 2**64:
        raise Rejected("Invalid bounty ID.")


def accept(db_path, contract, bounty, contributor, raw, signer):
    check_bounty(contract, bounty)
    if not StrKey.is_valid_ed25519_public_key(contributor):
        raise Rejected("Contributor must be a Stellar account address.")
    entry = evaluate(raw, Stacking())
    submission_id = digest(raw)
    key = (contract, str(bounty), submission_id)

    with closing(database(db_path)) as db, SorobanServer(testnet.RPC) as server:
        with db:
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute(
                "SELECT contributor, envelope, transaction_hash FROM submission WHERE contract=? AND bounty=? AND id=?",
                key,
            ).fetchone()
            if existing and existing[2]:
                raise Duplicate(f"Submission {submission_id} was already paid.")
            envelope = None
            if existing:
                if existing[0] != contributor:
                    raise Duplicate("This submission already has a payout pending for another contributor.")
                envelope = TransactionEnvelope.from_xdr(existing[1], testnet.NETWORK)
            if envelope is None or testnet.ended_without_payment(server, envelope):
                funded = testnet.get_bounty(contract, bounty)
                if scval.from_bytes(funded["terms_hash"]).hex() != TERMS_HASH:
                    raise Rejected("Bounty terms do not match the stacking task.")
                if testnet.address(funded["evaluator"]) != signer.public_key:
                    raise Rejected("Signer is not this bounty's evaluator.")
                args = [scval.to_uint64(bounty), scval.to_bytes(bytes.fromhex(submission_id)), scval.to_address(contributor)]
                previous = testnet.read(contract, "get_payout", args[:2])
                if previous.type != xdr.SCValType.SCV_VOID:
                    raise Duplicate(f"Submission {submission_id} was already paid on-chain.")
                envelope = testnet.call(server, contract, signer, "release", args)
                db.execute(
                    """INSERT INTO submission VALUES (?, ?, ?, ?, ?, ?, NULL)
                       ON CONFLICT(contract, bounty, id) DO UPDATE SET envelope=excluded.envelope""",
                    (*key, contributor, raw, envelope.to_xdr()),
                )

        result = testnet.submit(server, envelope)
        with db:
            updated = db.execute(
                "UPDATE submission SET transaction_hash=? WHERE contract=? AND bounty=? AND id=? AND transaction_hash IS NULL",
                (result.transaction_hash, *key),
            )
            if updated.rowcount != 1:
                raise Duplicate(f"Submission {submission_id} was already paid.")
    return {
        "submission_id": submission_id, "contributor": contributor, "variant": entry["variant"],
        "transaction_hash": result.transaction_hash, "ledger": result.ledger,
    }


def export(db_path, contract, bounty, destination):
    check_bounty(contract, bounty)
    if destination.exists():
        raise FileExistsError(destination)
    with closing(sqlite3.connect(f"{db_path.resolve().as_uri()}?mode=ro", uri=True)) as db:
        rows = db.execute(
            """SELECT id, contributor, payload, transaction_hash FROM submission
               WHERE contract=? AND bounty=? AND transaction_hash IS NOT NULL ORDER BY rowid""",
            (contract, str(bounty)),
        ).fetchall()
    if not rows:
        raise ValueError("This bounty has no paid submissions.")

    sim = Stacking()
    manifest = {"network": "testnet", "contract": contract, "bounty_id": bounty,
                "terms_sha256": TERMS_HASH, "license": SPEC["license"], "episodes": []}
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as temp:
        staged = Path(temp) / destination.name
        with ExitStack() as stack:
            recorder = Recorder(staged, sim, stack)
            submissions = staged / "submissions"
            submissions.mkdir()
            for index, (submission_id, contributor, payload, tx_hash) in enumerate(rows):
                if digest(payload) != submission_id:
                    raise ValueError("Saved submission digest mismatch.")
                entry = evaluate(payload, sim)
                rollout(sim, entry["variant"], entry["actions"], lambda frame, _: recorder.capture(frame))
                recorder.save(sim)
                relative = f"submissions/{submission_id}.json"
                (staged / relative).write_bytes(payload)
                manifest["episodes"].append({
                    "episode_index": index, "submission_id": submission_id, "contributor": contributor,
                    "variant": entry["variant"], "submission": relative, "transaction_hash": tx_hash,
                    "transaction_url": f"{testnet.EXPLORER}/tx/{tx_hash}",
                })
        (staged / "manifest.json").write_bytes(canonical(manifest))
        (staged / "task.json").write_bytes(canonical(SPEC))
        staged.rename(destination)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    make = commands.add_parser("sample")
    make.add_argument("variant", choices=SPEC["variants"])
    make.add_argument("output", type=Path)
    check = commands.add_parser("evaluate")
    check.add_argument("submission", type=Path)
    pay = commands.add_parser("submit")
    pay.add_argument("submission", type=Path)
    pay.add_argument("--contributor", required=True)
    save = commands.add_parser("export")
    save.add_argument("output", type=Path)
    for command in (pay, save):
        command.add_argument("--db", type=Path, required=True)
        command.add_argument("--contract", default=testnet.DEFAULT_CONTRACT)
        command.add_argument("--bounty", type=int, required=True)
    args = parser.parse_args()

    try:
        if args.command == "sample":
            raw = canonical(sample(Stacking(), args.variant))
            with args.output.open("xb") as file:
                file.write(raw)
            result = {"submission_id": digest(raw), "path": str(args.output)}
        elif args.command == "evaluate":
            raw = load_submission(args.submission)
            entry = evaluate(raw, Stacking())
            result = {"submission_id": digest(raw), "variant": entry["variant"], **entry["outcome"]}
        elif args.command == "submit":
            secret = os.environ.get("ROBOTBOUNTY_EVALUATOR_SECRET")
            if not secret:
                raise ValueError("Set ROBOTBOUNTY_EVALUATOR_SECRET to the testnet evaluator's secret.")
            result = accept(args.db, args.contract, args.bounty, args.contributor,
                            load_submission(args.submission), Keypair.from_secret(secret))
        else:
            result = export(args.db, args.contract, args.bounty, args.output)
    except (OSError, RuntimeError, sqlite3.Error, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(canonical(result).decode(), end="")


if __name__ == "__main__":
    main()
