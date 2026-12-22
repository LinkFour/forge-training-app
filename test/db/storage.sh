#!/usr/bin/env bash
# Zdjęcia w Storage na atrapie schematu storage: kto może wgrać, obejrzeć i usunąć plik. Woła run.sh, baza w $1.
set -euo pipefail
P="psql -q -X -v ON_ERROR_STOP=1 -d $1"
$P >/dev/null <<'S'
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text, created_at timestamptz default now());
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, anon;
grant select, insert, update, delete on storage.objects to authenticated, anon;
S
for i in 1 2; do for f in friends feed teams; do $P -f supabase/$f.sql >/dev/null; done; done
PGOPTIONS="-c client_min_messages=notice" $P -f test/db/storage_test.sql 2>&1 >/dev/null | sed -e 's/^psql:[^ ]* NOTICE:  //' -e 's/^NOTICE:  //' -e '/^CONTEXT:/d'
exit "${PIPESTATUS[0]}"
