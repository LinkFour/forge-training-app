#!/usr/bin/env bash
# Testy bazy na czystym PostgreSQL. Połączenie z PG* (PGHOST, PGPORT, PGUSER, PGPASSWORD).
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=forge_test_$$
psql -q -v ON_ERROR_STOP=1 -d postgres -c "create database $DB"
trap '[ -n "${KEEP:-}" ] || psql -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
P="psql -q -X -v ON_ERROR_STOP=1 -d $DB"
export PGOPTIONS="-c client_min_messages=warning"
$P -f test/db/stub.sql >/dev/null
# każdy plik dwa razy: musi dać się uruchomić wielokrotnie
for f in supabase/schema.sql supabase/friends.sql supabase/feed.sql supabase/live.sql supabase/push.sql supabase/teams.sql supabase/schema.sql supabase/friends.sql supabase/feed.sql supabase/live.sql supabase/push.sql supabase/teams.sql; do $P -f "$f" >/dev/null; done
cat test/db/test.sql test/db/live_test.sql test/db/feed_test.sql test/db/push_test.sql test/db/teams_test.sql test/db/people_test.sql | PGOPTIONS="-c client_min_messages=notice" $P -f - 2>&1 >/dev/null | sed -e 's/^psql:[^ ]* NOTICE:  //' -e 's/^NOTICE:  //' -e '/^CONTEXT:/d'
rc="${PIPESTATUS[0]}"; [ "$rc" = 0 ] || exit "$rc"
bash test/db/race.sh "$DB"
bash test/db/storage.sh "$DB"
