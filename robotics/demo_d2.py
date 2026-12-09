import argparse
from pathlib import Path
import time

import requests
from stellar_sdk import Asset, Keypair, SorobanServer, scval

from . import testnet
from .d2 import Duplicate, accept, export
from .stacking import SPEC, TERMS_HASH, Rejected, Stacking, canonical, evaluate, sample
from .teleop import HOME


UNIT = 10_000_000
FUNDBOT = "https://friendbot.stellar.org"


def require_rejection(check, exception, label):
    try:
        check()
    except exception as error:
        print(f"{label}: {error}", flush=True)
    else:
        raise RuntimeError(f"{label} was accepted.")


def provision(server, contract):
    issuer, requester, evaluator, contributor = (Keypair.random() for _ in range(4))
    for account in (issuer, requester, evaluator, contributor):
        requests.get(FUNDBOT, params={"addr": account.public_key}, timeout=30).raise_for_status()
    asset = Asset("USDC", issuer.public_key)
    token = asset.contract_id(testnet.NETWORK)
    deploy = testnet.builder(server, issuer).append_create_stellar_asset_contract_from_asset_op(asset)
    testnet.submit(server, testnet.signed(server, deploy, issuer))
    for account in (requester, contributor):
        trust = testnet.builder(server, account).append_change_trust_op(asset)
        testnet.submit(server, testnet.signed(server, trust, account, soroban=False))
    mint = testnet.call(server, token, issuer, "mint", [
        scval.to_address(requester.public_key), scval.to_int128(2 * UNIT),
    ])
    testnet.submit(server, mint)

    create = testnet.call(server, contract, requester, "create_bounty", [
        scval.to_address(requester.public_key), scval.to_address(evaluator.public_key), scval.to_address(token),
        scval.to_int128(UNIT), scval.to_int128(2 * UNIT), scval.to_uint64(int(time.time()) + 3600),
        scval.to_bytes(bytes.fromhex(TERMS_HASH)),
    ])
    created = testnet.submit(server, create)
    bounty = scval.from_uint64(testnet.returned(created))
    fund = testnet.call(server, contract, requester, "fund", [scval.to_uint64(bounty), scval.to_int128(2 * UNIT)])
    funded = testnet.submit(server, fund)
    return bounty, token, issuer.public_key, evaluator, contributor.public_key, created, funded


def main():
    parser = argparse.ArgumentParser(description="Run the stacking marketplace flow with fresh Stellar testnet accounts.")
    parser.add_argument("--contract", default=testnet.DEFAULT_CONTRACT)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True)
    db = args.out / "payouts.sqlite"

    sim = Stacking()
    payloads = {variant: canonical(sample(sim, variant)) for variant in SPEC["variants"]}
    for variant, payload in payloads.items():
        evaluate(payload, sim)
        (args.out / f"{variant}.json").write_bytes(payload)
        print(f"{variant} stack passed replay.", flush=True)
    missing_stack = canonical(sample(sim, "near", actions=[HOME.tolist()] * 30))
    require_rejection(lambda: evaluate(b"{}", sim), Rejected, "Malformed submission rejected")
    require_rejection(lambda: evaluate(missing_stack, sim), Rejected, "Failed stack rejected")
    print("Creating and funding a bounty with test USDC.", flush=True)

    with SorobanServer(testnet.RPC) as server:
        bounty, token, issuer, signer, contributor, created, funded = provision(server, args.contract)
    print(f"Funded bounty {bounty}: {funded.transaction_hash}", flush=True)
    progress = {"network": "testnet", "contract": args.contract, "bounty_id": bounty,
                "test_asset": f"USDC:{issuer}", "token_contract": token,
                "create_transaction": created.transaction_hash, "fund_transaction": funded.transaction_hash}
    (args.out / "evidence.json").write_bytes(canonical(progress))

    receipts = []
    for variant, payload in payloads.items():
        receipt = accept(db, args.contract, bounty, contributor, payload, signer)
        receipts.append(receipt)
        progress["payouts"] = receipts
        (args.out / "evidence.json").write_bytes(canonical(progress))
        print(f"Paid {variant} stack: {receipt['transaction_hash']}", flush=True)
    duplicate = next(iter(payloads.values()))
    require_rejection(
        lambda: accept(db, args.contract, bounty, contributor, duplicate, signer),
        Duplicate, "Duplicate rejected locally",
    )
    require_rejection(
        lambda: accept(args.out / "separate.sqlite", args.contract, bounty, contributor, duplicate, signer),
        Duplicate, "Duplicate rejected using on-chain payout state",
    )
    state = testnet.get_bounty(args.contract, bounty)
    balance = testnet.read(token, "balance", [scval.to_address(contributor)])
    if scval.from_uint32(state["payouts"]) != len(receipts) or scval.from_int128(balance) != 2 * UNIT:
        raise RuntimeError("Unexpected payout count or contributor balance.")
    progress["confirmed_payout_count"] = scval.from_uint32(state["payouts"])
    progress["confirmed_contributor_balance_stroops"] = scval.from_int128(balance)
    (args.out / "evidence.json").write_bytes(canonical(progress))
    manifest = export(db, args.contract, bounty, args.out / "dataset")
    print(f"Exported {len(manifest['episodes'])} paid episodes to {args.out / 'dataset'}.", flush=True)


if __name__ == "__main__":
    main()
