#!/usr/bin/env bash
# Concatenates supabase/migrations/*.sql (in order) into supabase/setup.sql,
# for pasting into the Supabase dashboard SQL editor in one go.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/supabase/setup.sql"
{
  echo "-- ============================================================================="
  echo "-- Listen Together — full database setup (GENERATED, do not edit by hand)"
  echo "-- Built from supabase/migrations/*.sql with: npm run db:bundle"
  echo "--"
  echo "-- Paste into Supabase → SQL Editor → New query, then Run. Safe to run again."
  echo "-- ============================================================================="
  for f in "$ROOT"/supabase/migrations/*.sql; do
    echo
    echo "-- >>> $(basename "$f")"
    cat "$f"
  done
} > "$OUT"
echo "Wrote $OUT ($(wc -l < "$OUT" | tr -d ' ') lines)"
