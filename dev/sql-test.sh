#!/usr/bin/env bash
# Prüft die Datenbank-Migrationen gegen ein lokales PostgreSQL (16+) mit nachgebildeter Supabase-Umgebung:
# Sicherheitsregeln für Plus, Kontingent und "Konto löschen". Läuft nicht in "npm test", weil es
# ein installiertes PostgreSQL braucht.  Aufruf: bash dev/sql-test.sh
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)
[ -x "$BIN/initdb" ] || { echo "PostgreSQL nicht gefunden"; exit 2; }
DIR=$(mktemp -d /var/tmp/bs-sqltest.XXXXXX)
RUN=()
if [ "$(id -u)" = 0 ]; then chown postgres "$DIR"; RUN=(su postgres -s /bin/bash -c); fi
run() { if [ ${#RUN[@]} -gt 0 ]; then "${RUN[@]}" "$*"; else bash -c "$*"; fi; }
run "$BIN/initdb -D $DIR/db -A trust -U postgres >/dev/null && $BIN/pg_ctl -D $DIR/db -o '-p 55433 -k $DIR' -l $DIR/log start >/dev/null"
trap 'run "$BIN/pg_ctl -D $DIR/db stop -m fast >/dev/null"; rm -rf "$DIR"' EXIT
sleep 1
P=(psql -h "$DIR" -p 55433 -U postgres -v ON_ERROR_STOP=1 -q -d postgres)
"${P[@]}" -f dev/sql/supabase-stub.sql
for f in supabase/migrations/20261206*.sql; do "${P[@]}" -f "$f" 2>/dev/null; done
# ein bestehendes Konto vor der Plus-Migration (bekommt Plus unbefristet)
"${P[@]}" -c "insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000000a', 'o@example.invalid')"
"${P[@]}" -f supabase/migrations/20261207000000_konto_plus.sql
"${P[@]}" -f supabase/migrations/20261207000000_konto_plus.sql 2>/dev/null # zweimal: muss gefahrlos wiederholbar sein
OUT=$("${P[@]}" -f dev/sql/plus-test.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //')
echo "$OUT"
if grep -q FEHLER <<<"$OUT"; then echo "Fehler gefunden"; exit 1; fi
echo "Alle SQL-Prüfungen bestanden"
