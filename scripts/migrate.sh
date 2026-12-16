#!/usr/bin/env bash
# Applies supabase/migrations/*.sql in order, once each. Tracks what has run in mb_admin.schema_migrations
# (a schema the API does not expose). Each file runs in its own transaction. Connection comes from PG* variables.
set -euo pipefail
export PGSSLMODE=require
psql -v ON_ERROR_STOP=1 -q -c "create schema if not exists mb_admin; create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz not null default now());"
for f in $(ls supabase/migrations/*.sql | sort); do
  name=$(basename "$f")
  done_already=$(psql -tA -c "select 1 from mb_admin.schema_migrations where name = '$name'")
  if [ "$done_already" = "1" ]; then echo "skip  $name"; continue; fi
  echo "apply $name"
  psql -v ON_ERROR_STOP=1 -q --single-transaction -f "$f" -c "insert into mb_admin.schema_migrations (name) values ('$name') on conflict do nothing;"
done
