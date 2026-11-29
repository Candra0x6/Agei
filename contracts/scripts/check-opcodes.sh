#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
name="${1:-AgeiGate}"
code="$(forge inspect "$name" deployedBytecode)"
listing="$(cast disassemble "$code")"
bad="$(printf '%s\n' "$listing" | grep -cE '^[0-9a-f]+: (MCOPY|TLOAD|TSTORE)$' || true)"
push0="$(printf '%s\n' "$listing" | grep -cE '^[0-9a-f]+: PUSH0$' || true)"
echo "contract=$name bytes=$(( (${#code} - 2) / 2 )) forbidden_cancun_opcodes=$bad push0=$push0"
test "$bad" = "0"
