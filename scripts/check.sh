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

# Tant qu'aucune stack n'est branchée, échoue dès qu'un projet apparaît :
# sinon tout serait vert sans qu'aucun test ne tourne.
# À remplacer par les vraies commandes (installation, lint, build, tests).
project_checks() {
  local found
  found=$(files package.json '**/package.json' pyproject.toml '**/pyproject.toml' \
    requirements.txt '**/requirements.txt' go.mod '**/go.mod' Cargo.toml '**/Cargo.toml' \
    composer.json '**/composer.json' Gemfile '**/Gemfile' pom.xml '**/pom.xml' \
    '*.gradle' '*.gradle.kts' pubspec.yaml '**/pubspec.yaml' '*.csproj' | tr '\0' '\n')
  [ -z "$found" ] || {
    echo "Projet détecté, mais ses tests ne sont pas branchés dans scripts/check.sh :"
    echo "$found"
    return 1
  }
}

check "Syntaxe des scripts shell" shell_syntax
check "JSON des réglages Claude" claude_settings_json
check "Aucun fichier de secrets" no_secret_files
check "Aucun marqueur de conflit" no_conflict_markers
check "Tests du projet" project_checks

echo
if [ ${#failed[@]} -gt 0 ]; then
  echo "En échec :"
  printf -- '- %s\n' "${failed[@]}"
  exit 1
fi
echo "Tous les contrôles passent."
