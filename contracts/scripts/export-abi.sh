#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
forge build -j 2 >/dev/null
mkdir -p abi
forge inspect AgeiGate abi --json > abi/AgeiGate.json
echo "wrote abi/AgeiGate.json"
