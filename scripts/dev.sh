#!/bin/bash
# Appli complète en local, sur http://localhost:8787, avec une base D1 locale.
# --test : base jetable et, si CATALOGUE_URL est posée, un autre catalogue que la BnF.
cd "$(dirname "$0")/.." || exit 1
export WRANGLER_SEND_METRICS=false
base=.wrangler/state
if [ "$1" = "--test" ]; then base=.wrangler/test; rm -rf "$base"; fi

npx vite build --logLevel warn || exit 1
npx wrangler d1 migrations apply DB --local --persist-to "$base" < /dev/null || exit 1
# local-upstream : sans lui, wrangler se présente comme libris.vimaire.me et la connexion locale est refusée.
exec npx wrangler dev --port 8787 --persist-to "$base" --var AUTH_LOCALE:1 \
  --local-upstream localhost:8787 \
  ${CATALOGUE_URL:+--var "CATALOGUE_URL:$CATALOGUE_URL"}
