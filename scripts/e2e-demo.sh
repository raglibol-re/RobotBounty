#!/usr/bin/env bash
# Full D3 run on Stellar testnet through the evaluator's HTTP API:
# fresh accounts -> create + fund bounty -> accepted upload with payout -> duplicate rejected
# -> refund after the deadline. Writes docs/evidence/d3-run.md.
#
#   EVALUATOR_URL=http://127.0.0.1:8787 ./scripts/e2e-demo.sh      # local evaluator
#   EVALUATOR_URL=https://<deployment>/api ./scripts/e2e-demo.sh    # deployed evaluator
# Set VERCEL_PROTECTION_BYPASS for a protected Vercel preview deployment.
set -euo pipefail

cd "$(dirname "$0")/.."

fail() { echo "error: $*" >&2; exit 1; }

EVALUATOR_URL="${EVALUATOR_URL:-http://127.0.0.1:8787}"

if [[ -x robotics/.venv/bin/python ]]; then
  PYTHON=robotics/.venv/bin/python
elif [[ -x robotics/.venv/Scripts/python.exe ]]; then
  PYTHON=robotics/.venv/Scripts/python.exe
else
  PYTHON="${PYTHON:-python3}"
fi
command -v "$PYTHON" >/dev/null 2>&1 || fail "Python not found. Set up robotics/.venv as described in the README."
"$PYTHON" -c "import stellar_sdk, requests" 2>/dev/null \
  || fail "Missing Python packages. Run: $PYTHON -m pip install -r robotics/requirements-evaluator.txt"
command -v curl >/dev/null 2>&1 || fail "curl not found."
BYPASS=()
[[ -n "${VERCEL_PROTECTION_BYPASS:-}" ]] && BYPASS=(-H "x-vercel-protection-bypass: $VERCEL_PROTECTION_BYPASS")
curl -fsS --max-time 60 "${BYPASS[@]}" "$EVALUATOR_URL/health" >/dev/null \
  || fail "Evaluator not reachable at $EVALUATOR_URL/health. Start it with: $PYTHON -m robotics.http_api"
curl -sS --max-time 30 -o /dev/null https://soroban-testnet.stellar.org \
  || fail "Stellar testnet RPC is not reachable."

CONTRACT="${ROBOTBOUNTY_CONTRACT:-CDHZXLCAPTHWXT34MMVXXLJKS66ELNA5YHWER7H565523LOEN2KAANRL}"
exec "$PYTHON" -m robotics.e2e --evaluator-url "$EVALUATOR_URL" --contract "$CONTRACT" "$@"
