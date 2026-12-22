#!/bin/bash
# Contrôles à passer avant une PR. Lancé par le hook Stop (sessions cloud) et par la CI.
# Doit marcher sur Ubuntu depuis un clone frais, et rester sous deux minutes.
cd "$(dirname "$0")/.." || exit 1

failed=()
check() {
  local name="$1"; shift
  echo "== $name"
  "$@" || failed+=("$name")
}

# Fichiers suivis par git, plus les nouveaux qui ne sont pas ignorés
files() { git ls-files -z --cached --others --exclude-standard -- "$@"; }

shell_syntax() {
  local f status=0
  while IFS= read -r -d '' f; do
    [ ! -f "$f" ] || bash -n "$f" || status=1
  done < <(files '*.sh')
  return $status
}

claude_settings_json() {
  python3 -m json.tool .claude/settings.json > /dev/null
}

no_secret_files() {
  local found
  found=$(files '.env' '.env.*' '**/.env' '**/.env.*' '*.pem' '*.key' | tr '\0' '\n' | grep -v '\.env\.example$')
  [ -z "$found" ] || { echo "Fichiers de secrets non ignorés :"; echo "$found"; return 1; }
}

no_conflict_markers() {
  ! git grep --untracked -nE '^(<{7}|>{7}) '
}

dependencies() {
  [ node_modules/.package-lock.json -nt package-lock.json ] || npm ci --no-audit --no-fund
}

types() { npm run --silent typecheck; }

acceptance() {
  # Les tests sont écrits avant l'appli : on vérifie qu'ils se chargent,
  # et ils deviennent obligatoires dès que src/ existe.
  if [ ! -d src ]; then
    echo "src/ n'existe pas encore : tests d'acceptation listés, PAS exécutés."
    npx playwright test --list | tail -n 1
    return "${PIPESTATUS[0]}"
  fi
  if [ "$CI" = "true" ]; then npx playwright install --with-deps chromium || return 1; fi
  npm run --silent test:acceptance -- --trace off --reporter=line
}

check "Syntaxe des scripts shell" shell_syntax
check "JSON des réglages Claude" claude_settings_json
check "Aucun fichier de secrets" no_secret_files
check "Aucun marqueur de conflit" no_conflict_markers
check "Dépendances" dependencies
check "Types" types
check "Tests d'acceptation" acceptance

echo
if [ ${#failed[@]} -gt 0 ]; then
  echo "En échec :"
  printf -- '- %s\n' "${failed[@]}"
  exit 1
fi
echo "Tous les contrôles passent."
