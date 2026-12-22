#!/bin/bash
# Tests automatiques d'AWE Games : base locale jetable + navigateur. Rien ne touche la vraie base.
# Besoins : PostgreSQL 16, Python + Playwright, et three.js en local (AWE_THREE=dossier node_modules).
# Usage : tests/lancer.sh            tout
#         tests/lancer.sh enligne    la sauvegarde seulement (rapide)
#         tests/lancer.sh jeux       les clés des jeux seulement
set -e; cd "$(dirname "$0")/.."; B=${PGBIN:-/usr/lib/postgresql/16/bin}; export AWE_PG=${AWE_PG:-5499}; D=$(mktemp -d)
P(){ if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$D"
trap 'P "$B/pg_ctl -D $D/b -m immediate stop" >/dev/null 2>&1; rm -rf "$D"' EXIT
P "$B/initdb -D $D/b -U postgres --auth=trust >/dev/null && $B/pg_ctl -D $D/b -o '-p $AWE_PG -k /tmp' -l $D/b/log -w start >/dev/null"
S="psql -h /tmp -p $AWE_PG -U postgres -qAtX -v ON_ERROR_STOP=1"
$S -c 'create role anon; create role authenticated;'; $S -f supabase/sauvegardes.sql
echo "— Base"; $S -f tests/sauvegardes.test.sql 2>&1 | sed -n 's/.*NOTICE:  ok  /ok     /p;/ERROR/p'
$S -c 'truncate saves, saves_essais'
python3 tests/sauvegarde_test.py "$@"
