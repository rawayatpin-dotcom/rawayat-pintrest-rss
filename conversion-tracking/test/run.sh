#!/usr/bin/env bash
# Fresh isolated environment: v2.0.1 schema → pre-deployment rows → migration 0002 → local Worker + mock Pinterest → suite.
# Synthetic data only; nothing here touches production.
set -e
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
export WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true
kill_tree() { local p=$1; for c in $(pgrep -P "$p" 2>/dev/null); do kill_tree "$c"; done; kill "$p" 2>/dev/null || true; }
cleanup() {
  for f in .test-dev.pid .test-mock.pid; do [ -f "$f" ] && kill_tree "$(cat "$f")"; rm -f "$f"; done
  # workerd children of this project's local dev server only
  for p in $(pgrep -f "${ROOT}/node_modules/@cloudflare/workerd" 2>/dev/null); do kill "$p" 2>/dev/null || true; done
  return 0
}
cleanup
trap cleanup EXIT
rm -rf .wrangler-test .wrangler-test.log
D1="npx wrangler d1 execute rawayat-conversions-test --local --config wrangler.test.toml --persist-to .wrangler-test"
$D1 --file "${OLD_SCHEMA:-test/schema-v2.0.1.sql}" >/dev/null
$D1 --file test/seed-pre-migration.sql >/dev/null
$D1 --file migrations/0002_consent_v2_0_2.sql >/dev/null
node test/mock-pinterest.mjs > /tmp/mock.log 2>&1 &
echo $! > .test-mock.pid
npx wrangler dev --config wrangler.test.toml --persist-to .wrangler-test --test-scheduled --ip 127.0.0.1 --port 8787 > .wrangler-test.log 2>&1 &
echo $! > .test-dev.pid
for i in $(seq 1 60); do curl -s http://127.0.0.1:8787/ >/dev/null 2>&1 && break; sleep 1; done
curl -s http://127.0.0.1:8787/; echo
node test/run-consent-tests.mjs
