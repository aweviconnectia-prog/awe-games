#!/bin/bash
# Tests de « Pas net » (contretype) : base PostgreSQL locale jetable + navigateurs. Rien ne touche la vraie base.
# Besoins : PostgreSQL 16, Python + psycopg + Playwright. Usage : tests/contretype.sh [base|jeu]   (sans rien : tout)
set -e; cd "$(dirname "$0")/.."; B=${PGBIN:-/usr/lib/postgresql/16/bin}; export AWE_PG=${AWE_PG:-5498}; D=$(mktemp -d)
P(){ if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$D"
trap 'P "$B/pg_ctl -D $D/b -m immediate stop" >/dev/null 2>&1; rm -rf "$D"' EXIT
P "$B/initdb -D $D/b -U postgres --auth=trust >/dev/null && $B/pg_ctl -D $D/b -o '-p $AWE_PG -k /tmp -c fsync=off' -l $D/b/log -w start >/dev/null"
S="psql -h /tmp -p $AWE_PG -U postgres -qAtX -v ON_ERROR_STOP=1"
$S -c 'create role anon; create role authenticated;'; $S -f supabase/contretype.sql; $S -f supabase/contretype.sql 2>/dev/null # relançable
[ "$1" = jeu ] || python3 tests/contretype_base.py
# le jeu est testé avec la vraie banque quand elle est là
[ "$1" = base ] || [ ! -f supabase/contretype_banque.sql ] || { $S -f supabase/contretype_banque.sql; $S -f supabase/contretype_proches.sql; $S -f tests/contretype_proches.sql; }
[ "$1" = base ] || [ ! -f tests/contretype_jeu.py ] || python3 tests/contretype_jeu.py
