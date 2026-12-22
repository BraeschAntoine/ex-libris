#!/bin/bash
# Appli complète en local, sur http://localhost:8787, avec sa propre base Postgres (port 8789).
# --test : base jetable et, si CATALOGUE_URL est posée, un autre catalogue que la BnF.
cd "$(dirname "$0")/.." || exit 1

bin=$(dirname "$(command -v initdb || ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")
[ -x "$bin/initdb" ] || { echo "Postgres est introuvable : installe-le (paquet « postgresql »)." >&2; exit 1; }

# Postgres refuse de tourner en root (sessions cloud) : on passe alors par l'utilisateur postgres.
en_postgres=()
donnees="$PWD/.base-locale"
if [ "$(id -u)" = 0 ]; then en_postgres=(runuser -u postgres --); donnees=/var/tmp/ex-libris-base; fi
options=()
if [ "$1" = "--test" ]; then
  donnees="/tmp/ex-libris-test-$(id -u)"
  rm -rf "$donnees"
  options=(-c fsync=off)
fi
if [ ! -s "$donnees/PG_VERSION" ]; then
  mkdir -p "$donnees"
  [ "$(id -u)" != 0 ] || chown postgres "$donnees"
  (cd / && "${en_postgres[@]}" "$bin/initdb" -D "$donnees" -U ex_libris -A trust -E UTF8 --no-locale > /dev/null) || exit 1
fi

npm run --silent build > /dev/null || exit 1

# Joignable de cette machine seulement. Même groupe de processus que ce script : il s'arrête avec lui.
(cd / && exec "${en_postgres[@]}" "$bin/postgres" -D "$donnees" -p 8789 -c listen_addresses=127.0.0.1 \
  -c unix_socket_directories= -c log_min_messages=fatal "${options[@]}") &
trap 'kill %1 2>/dev/null; wait' EXIT
for _ in $(seq 50); do "$bin/pg_isready" -q -U ex_libris -h 127.0.0.1 -p 8789 && break; sleep 0.2; done

DATABASE_URL=postgres://ex_libris@127.0.0.1:8789/postgres URL_PUBLIQUE=http://localhost:8787 AUTH_LOCALE=1 PORT=8787 \
  node dist-serveur/main.js
