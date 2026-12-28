#!/usr/bin/env bash
# Smoke test the deployed GraphQL API. Usage:
#   GRAPHQL_URL=https://.../graphql ./scripts/smoke-test.sh
set -euo pipefail
: "${GRAPHQL_URL:?set GRAPHQL_URL to the API Gateway /graphql endpoint}"

echo "POST $GRAPHQL_URL  { health items { id title done } }"
RESP=$(curl -sf -X POST "$GRAPHQL_URL" \
  -H 'content-type: application/json' \
  -d '{"query":"{ health items { id title done } }"}')
echo "$RESP"
echo "$RESP" | grep -q '"health"' || { echo "SMOKE TEST FAILED"; exit 1; }
echo "SMOKE TEST PASSED"
