#!/bin/bash
# Pseudo obligatoire, groupes et « tirer pour actualiser » : base locale jetable + navigateurs. Rien ne touche la vraie base.
# Usage : tests/classement.sh      (AWE_IMG=dossier pour garder des captures)
set -e; cd "$(dirname "$0")/.."; B=${PGBIN:-/usr/lib/postgresql/16/bin}; export AWE_PG=${AWE_PG:-5498}; D=$(mktemp -d)
P(){ if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$D"
trap 'P "$B/pg_ctl -D $D/b -m immediate stop" >/dev/null 2>&1; rm -rf "$D"' EXIT
P "$B/initdb -D $D/b -U postgres --auth=trust >/dev/null && $B/pg_ctl -D $D/b -o '-p $AWE_PG -k /tmp' -l $D/b/log -w start >/dev/null"
S="psql -h /tmp -p $AWE_PG -U postgres -qAtX -v ON_ERROR_STOP=1"
$S -c 'create role anon; create role authenticated;'; $S -f supabase/classement.sql -f supabase/groupes.sql -f supabase/sauvegardes.sql 2>/dev/null
python3 tests/classement_test.py "$@"
