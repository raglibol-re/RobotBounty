#!/usr/bin/env bash
# End-to-end run of the bounty contract on Stellar testnet:
# create -> fund -> release (x2) -> duplicate rejected -> refund after deadline.
set -euo pipefail

NET=testnet
REWARD=100000000      # 10 USDC (7 decimals)
BUDGET=300000000      # 30 USDC
WAIT=90               # seconds until the deadline

stellar network use "$NET"

for k in issuer requester evaluator contributor; do
  stellar keys address "$k" >/dev/null 2>&1 || stellar keys generate "$k" --network "$NET" --fund
done

ISSUER=$(stellar keys public-key issuer)
ASSET="USDC:$ISSUER"

echo "== Test asset $ASSET"
stellar contract asset deploy --asset "$ASSET" --source issuer --alias usdc || true
for k in requester contributor; do
  stellar tx new change-trust --line "$ASSET" --source "$k" || true
done
stellar contract invoke --id usdc --source issuer -- mint --to requester --amount 1000000000

echo "== Build and deploy"
stellar contract build
CONTRACT=$(stellar contract deploy \
  --wasm target/wasm32v1-none/release/robotbounty_bounty.wasm \
  --source requester --alias robotbounty -- --token usdc)

TERMS_HASH=$(printf 'task: stack objects v1; license: CC-BY-4.0' | sha256sum | cut -d' ' -f1)
DEADLINE=$(( $(date +%s) + WAIT ))

echo "== create_bounty"
BOUNTY=$(stellar contract invoke --id robotbounty --source requester -- create_bounty \
  --requester requester --evaluator evaluator --token usdc \
  --reward "$REWARD" --budget "$BUDGET" --deadline "$DEADLINE" --terms_hash "$TERMS_HASH")
echo "bounty id: $BOUNTY"

echo "== fund"
stellar contract invoke --id robotbounty --source requester -- fund --bounty_id "$BOUNTY" --amount "$BUDGET"

SUB1=$(printf 'demo-submission-1' | sha256sum | cut -d' ' -f1)
SUB2=$(printf 'demo-submission-2' | sha256sum | cut -d' ' -f1)

echo "== release two submissions"
for S in "$SUB1" "$SUB2"; do
  stellar contract invoke --id robotbounty --source evaluator -- release \
    --bounty_id "$BOUNTY" --submission_id "$S" --contributor contributor
done

echo "== duplicate must fail"
if stellar contract invoke --id robotbounty --source evaluator -- release \
    --bounty_id "$BOUNTY" --submission_id "$SUB1" --contributor contributor 2>/dev/null; then
  echo "ERROR: duplicate was paid" && exit 1
fi
echo "duplicate rejected (AlreadyPaid)"

echo "== wait for deadline"
sleep $(( WAIT + 15 ))

echo "== refund"
stellar contract invoke --id robotbounty --source requester -- refund --bounty_id "$BOUNTY"

echo "== final state"
stellar contract invoke --id robotbounty --source requester -- get_bounty --bounty_id "$BOUNTY"
stellar contract invoke --id usdc --source requester -- balance --id contributor

echo
echo "Contract on stellar.expert: https://stellar.expert/explorer/testnet/contract/$CONTRACT"
