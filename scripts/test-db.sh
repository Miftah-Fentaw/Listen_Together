#!/usr/bin/env bash
# Spins up a throwaway Postgres, applies all migrations on top of small
# Supabase stubs, and runs the behaviour tests. Requires initdb/pg_ctl/psql.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORT="${PGTEST_PORT:-54329}"
export LC_ALL=C PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres

cleanup() { pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

initdb -D "$TMP/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -k '' -c listen_addresses=127.0.0.1" -l "$TMP/log" start >/dev/null
for _ in $(seq 1 30); do pg_isready -q && break; sleep 0.2; done

psql -q -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/local/00_supabase_stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -f "$f" 2>&1 | grep -v 'NOTICE' || true
done
OUT=""
for t in "$ROOT"/supabase/tests/local/[1-9]*.sql; do
  OUT+="$(psql -q -A -t -v ON_ERROR_STOP=1 -f "$t" 2>&1)"$'\n' || { echo "$OUT"; echo "FAILED in $(basename "$t")" >&2; exit 1; }
done
PASSED="$(grep -c -E '^(t|true)$' <<<"$OUT" || true)"
EXPECTED_ERRORS="$(grep -c 'ok (expected error)' <<<"$OUT" || true)"
if grep -q -E '^(f|false)$' <<<"$OUT"; then
  echo "$OUT"
  echo "FAILED: at least one assertion returned false." >&2
  exit 1
fi
echo "Passed: $PASSED assertions, $EXPECTED_ERRORS expected rejections."
