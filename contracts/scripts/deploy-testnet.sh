#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$here/.." && pwd)"
mode="${1:-broadcast}"

set -a
. "$repo/.env.testnet"
set +a

rpc=""
for host in rpc2testnet rpc4testnet rpc5testnet rpc1testnet rpc3testnet rpc6testnet; do
  url="https://$host.qie.digital"
  id="$(timeout 10 cast chain-id --rpc-url "$url" 2>/dev/null || true)"
  if [ "$id" = "1983" ]; then rpc="$url"; break; fi
done
test -n "$rpc" || { echo "no testnet RPC answered"; exit 1; }
echo "rpc=$rpc"

cd "$here"
flags=(script/DeployTestnet.s.sol:DeployTestnet --rpc-url "$rpc" --private-key "$DEPLOYER_PRIVATE_KEY" --legacy --slow --timeout 600 -j 2)
if [ "$mode" = "broadcast" ]; then
  forge script "${flags[@]}" --broadcast
  node scripts/finalize-deploy.mjs
else
  forge script "${flags[@]}"
fi
