#!/usr/bin/env bash
# Security tests on a throwaway local database with made-up people and a pretend Stripe. Never points at the live project.
# Needs: a local Postgres (PGHOST, PGPORT, PGUSER), POSTGREST and DENO (paths to the programs), Node 20+.
# REPO=<folder> tests another checkout of this repo (for a before and after). Usage: tests/security/run.sh [file.mjs ...]
set -euo pipefail; export DENO_NO_UPDATE_CHECK=1
here=$(cd "$(dirname "$0")" && pwd); export REPO=${REPO:-$(cd "$here/../.." && pwd)}
export PGHOST=${PGHOST:-127.0.0.1} PGPORT=${PGPORT:-5544} PGUSER=${PGUSER:-postgres} PGDATABASE=mbtest SECRET=localtestsecretlocaltestsecret1234
case "$PGHOST" in 127.0.0.1|localhost|/*) ;; *) echo "Local databases only"; exit 1 ;; esac
jwt(){ node -e 'const c=require("crypto"),b=x=>Buffer.from(JSON.stringify(x)).toString("base64url");const h=b({alg:"HS256",typ:"JWT"})+"."+b(JSON.parse(process.argv[1]));console.log(h+"."+c.createHmac("sha256",process.env.SECRET).update(h).digest("base64url"))' "$1"; }
ANON=$(jwt '{"role":"anon"}'); SVC=$(jwt '{"role":"service_role"}')
export ANON SUPABASE_URL=http://127.0.0.1:5600 SUPABASE_ANON_KEY=$ANON SUPABASE_SERVICE_ROLE_KEY=$SVC STRIPE_SECRET_KEY=sk_test_fake STRIPE_WEBHOOK_SECRET=whsec_fake STRIPE_CONNECT_WEBHOOK_SECRET=whsec_connect_fake ANTHROPIC_API_KEY=fake ZOOM_WEBHOOK_SECRET=zoomfake GHL_TOKEN=fake GHL_LOCATION_ID=loc GHL_WEBHOOK_SECRET=ghlfake SEND_EMAIL_HOOK_SECRET=v1,whsec_$(printf 'localtestlocaltestlocaltest' | base64)
log=$(mktemp -d); pids=(); trap 'kill "${pids[@]}" 2>/dev/null || true' EXIT
psql -q -d postgres -c 'drop database if exists mbtest with (force)' -c 'create database mbtest' 2>/dev/null
for r in anon authenticated service_role supabase_auth_admin; do psql -q -d postgres -c "drop role if exists $r" >/dev/null 2>&1 || true; psql -q -d postgres -c "create role $r $([ $r = service_role ] && echo bypassrls)" 2>/dev/null || true; done
grep -v '^create role' "$here/stub.sql" | psql -q -v ON_ERROR_STOP=1
psql -q -c 'create schema if not exists mb_admin; create table if not exists mb_admin.schema_migrations (name text primary key, applied_at timestamptz default now())'
for f in "$REPO"/supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 --single-transaction < <(grep -v "create extension if not exists pg_" "$f") >/dev/null 2>"$log/sql" || { echo "migration failed: $f"; cat "$log/sql"; exit 1; }; done
psql -q -v ON_ERROR_STOP=1 -f "$here/seed.sql" >/dev/null
PGRST_DB_URI="postgres://$PGUSER@$PGHOST:$PGPORT/mbtest" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=$SECRET PGRST_SERVER_PORT=5601 PGRST_LOG_LEVEL=crit "$POSTGREST" >"$log/rest" 2>&1 & pids+=($!)
node -e 'const h=require("http");h.createServer((q,r)=>{const o=q.url.startsWith("/storage")?(q.resume(),r.writeHead(200,{"content-type":"application/json"}),r.end(JSON.stringify({Key:"x",Id:"x"})),null):h.request({port:5601,host:"127.0.0.1",method:q.method,path:q.url.replace("/rest/v1",""),headers:q.headers},s=>{r.writeHead(s.statusCode,s.headers);s.pipe(r)});if(!o)return;o.on("error",()=>r.destroy());q.pipe(o)}).listen(5600)' >/dev/null 2>&1 & pids+=($!)
echo '{}' > "$log/empty.json"; i=5701
for f in member camp stripe billing family party lessons grading billing-hook signup practice ai email-hook logo curriculum money-hook push zoom-hook; do
  [ -f "$REPO/supabase/functions/mb-$f/index.ts" ] || { i=$((i+1)); continue; }
  "$DENO" run -A --no-lock --node-modules-dir=none --config "$log/empty.json" "$here/wrap.ts" "$REPO/supabase/functions/mb-$f/index.ts" $i >"$log/fn-$f" 2>&1 & pids+=($!); i=$((i+1)); done
n=5718; for p in 5601 $(seq 5701 $n); do for _ in $(seq 60); do (exec 3<>/dev/tcp/127.0.0.1/$p) 2>/dev/null && break; sleep .5; done; done
cd "$here"; bad=0; for t in "${@:-critical.mjs}"; do node "$t" || bad=1; done; grep -hiE "error" "$log"/fn-* | head -5 || true; exit $bad
