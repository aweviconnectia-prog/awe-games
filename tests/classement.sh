#!/bin/bash
# Pseudo obligatoire, groupes et « tirer pour actualiser » : base locale jetable + navigateurs. Rien ne touche la vraie base.
# Usage : tests/classement.sh      (AWE_IMG=dossier pour garder des captures)
set -e; cd "$(dirname "$0")/.."; B=${PGBIN:-/usr/lib/postgresql/16/bin}; export AWE_PG=${AWE_PG:-5498}; D=$(mktemp -d)
P(){ if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$D"
trap 'P "$B/pg_ctl -D $D/b -m immediate stop" >/dev/null 2>&1; rm -rf "$D"' EXIT
P "$B/initdb -D $D/b -U postgres --auth=trust >/dev/null && $B/pg_ctl -D $D/b -o '-p $AWE_PG -k /tmp' -l $D/b/log -w start >/dev/null"
S="psql -h /tmp -p $AWE_PG -U postgres -qAtX -v ON_ERROR_STOP=1"
$S -c 'create role anon; create role authenticated;'; $S -c "create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security"
for f in classement groupes sauvegardes retours suivi jetons protection protection; do $S -f supabase/$f.sql 2>&1 | grep -E 'ERROR' || true; done
echo '— Base : protection'; $S -f tests/protection.test.sql 2>&1 | sed -n 's/.*NOTICE:  ok  /ok     /p;/ERROR/p'; $S -c 'truncate scores cascade; truncate reports, freins'
python3 tests/classement_test.py "$@"
