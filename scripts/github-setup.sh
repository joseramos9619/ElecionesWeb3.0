#!/usr/bin/env bash
# Crea en GitHub las etiquetas, milestones, issues y el tablero de github-setup.json.
# Sin argumentos solo muestra lo que haría. Con --aplicar, lo crea.
# No duplica milestones, issues ni tableros con el mismo título.
# Requiere jq y gh con el permiso project (gh auth refresh -s project).
set -euo pipefail

case "${1:-}" in
  "") aplicar=false ;;
  --aplicar) aplicar=true ;;
  *) echo "Uso: bash scripts/github-setup.sh [--aplicar]" >&2; exit 2 ;;
esac

cd "$(dirname "$0")/.."
datos=scripts/github-setup.json
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
duenio=${repo%%/*}
proyecto=$(jq -r .proyecto "$datos")

hacer() {
  if $aplicar; then "$@" >/dev/null; fi
}

echo "Repositorio: $repo"
$aplicar || echo "Simulación: no se cambia nada. Usa --aplicar para crearlo."

# Consultas previas: si alguna falla, el script se detiene antes de crear nada.
milestones=$(gh api --paginate "repos/$repo/milestones?state=all&per_page=100" -q '.[].title')
issues=$(gh issue list -R "$repo" --state all --limit 1000 --json title,url)
tableros=$(gh project list --owner "$duenio" --limit 100 --format json)

echo "== Etiquetas"
while IFS= read -r e; do
  nombre=$(jq -r .name <<<"$e")
  echo "  $nombre"
  hacer gh label create "$nombre" -R "$repo" --force \
    --color "$(jq -r .color <<<"$e")" --description "$(jq -r .description <<<"$e")"
done < <(jq -c '.labels[]' "$datos")

echo "== Milestones"
while IFS= read -r m; do
  titulo=$(jq -r .title <<<"$m")
  if grep -Fxq -- "$titulo" <<<"$milestones"; then
    echo "  (ya existe) $titulo"
  else
    echo "  $titulo"
    hacer gh api "repos/$repo/milestones" -f title="$titulo" -f description="$(jq -r .description <<<"$m")"
  fi
done < <(jq -c '.milestones[]' "$datos")

echo "== Tablero"
numero=$(jq -r --arg t "$proyecto" '[.projects[] | select(.title == $t) | .number][0] // empty' <<<"$tableros")
if [[ -n $numero ]]; then
  echo "  (ya existe) $proyecto"
else
  echo "  $proyecto"
  if $aplicar; then
    numero=$(gh project create --owner "$duenio" --title "$proyecto" --format json -q .number)
  fi
fi
if $aplicar; then
  gh project link "$numero" --owner "$duenio" --repo "$repo" >/dev/null
fi

echo "== Issues"
while IFS= read -r i; do
  titulo=$(jq -r .title <<<"$i")
  url=$(jq -r --arg t "$titulo" '[.[] | select(.title == $t) | .url][0] // empty' <<<"$issues")
  if [[ -n $url ]]; then
    echo "  (ya existe) $titulo"
  else
    echo "  $titulo"
    if $aplicar; then
      url=$(gh issue create -R "$repo" --title "$titulo" --body "$(jq -r .body <<<"$i")" \
        --milestone "$(jq -r .milestone <<<"$i")" --label "$(jq -r '.labels | join(",")' <<<"$i")")
    fi
  fi
  # Agregar un issue que ya está en el tablero no lo duplica.
  if $aplicar; then
    gh project item-add "$numero" --owner "$duenio" --url "$url" >/dev/null
  fi
done < <(jq -c '.issues[]' "$datos")

if $aplicar; then echo "Listo: https://github.com/users/$duenio/projects/$numero"; fi
