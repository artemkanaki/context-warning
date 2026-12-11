#!/usr/bin/env bash
# Installs the context-warning mod into Claude Code's user skills directory.
# Re-running replaces any existing install.
#
#   ./install.sh [--warning N] [--error N]
#
# N is a plain token count, e.g. 150000.
set -euo pipefail

NAME="context-warning"
DEFAULT_WARNING=150000
DEFAULT_ERROR=250000

# Files that make up the installed mod, relative to the repo root.
FILES=(
  .claude-plugin/plugin.json
  hooks/hooks.json
  hooks/register.tsx
  types/index.d.ts
  LICENSE
)

usage() {
  cat <<EOF
Usage: ./install.sh [--warning N] [--error N]

Installs $NAME into \${CLAUDE_CONFIG_DIR:-~/.claude}/skills/$NAME,
replacing any existing install.

Options:
  --warning N   Tokens at which the yellow warning shows (default: 150000)
  --error N     Tokens at which the red warning shows (default: 250000)
  -h, --help    Show this help

N must be a plain number, e.g. 100000.
EOF
}

die() {
  echo "install.sh: $*" >&2
  exit 1
}

# Accepts a plain number of tokens, e.g. 150000.
parse_tokens() {
  [[ "$1" =~ ^[0-9]+$ ]] || die "$2 expects a plain number of tokens like 150000, got '$1'"
  echo $((10#$1))
}

warning=$DEFAULT_WARNING
error=$DEFAULT_ERROR

while [[ $# -gt 0 ]]; do
  case "$1" in
    --warning|--error)
      [[ $# -ge 2 ]] || die "$1 needs a value"
      value="$(parse_tokens "$2" "$1")"
      if [[ "$1" == --warning ]]; then warning=$value; else error=$value; fi
      shift 2
      ;;
    --warning=*) warning="$(parse_tokens "${1#*=}" --warning)"; shift ;;
    --error=*) error="$(parse_tokens "${1#*=}" --error)"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; die "unknown option '$1'" ;;
  esac
done

(( warning > 0 )) || die "--warning must be greater than 0"
(( error > warning )) || die "--error ($error) must be greater than --warning ($warning)"

src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for f in "${FILES[@]}"; do
  [[ -f "$src/$f" ]] || die "missing $f; run install.sh from a full clone of the repo"
done

skills_dir="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills"
dest="$skills_dir/$NAME"
mkdir -p "$skills_dir"

# Build the new copy next to the destination, then swap it in, so a failed
# install never leaves a half-written mod behind.
staging="$(mktemp -d "$skills_dir/.$NAME.XXXXXX")"
trap 'rm -rf "$staging"' EXIT

for f in "${FILES[@]}"; do
  mkdir -p "$staging/$(dirname "$f")"
  cp "$src/$f" "$staging/$f"
done

# Bake the thresholds into the installed copy.
k() { echo "$(( ($1 + 500) / 1000 ))k"; }

register="$staging/hooks/register.tsx"
sed -E \
  -e "s/^const WARNING_TOKENS = .*/const WARNING_TOKENS = $warning/" \
  -e "s/^const ERROR_TOKENS = .*/const ERROR_TOKENS = $error/" \
  "$register" > "$register.tmp"
mv "$register.tmp" "$register"

grep -q "^const WARNING_TOKENS = $warning\$" "$register" \
  && grep -q "^const ERROR_TOKENS = $error\$" "$register" \
  || die "could not set thresholds in hooks/register.tsx"

manifest="$staging/.claude-plugin/plugin.json"
sed -E "s/Warns at [0-9]+k and [0-9]+k/Warns at $(k "$warning") and $(k "$error")/" \
  "$manifest" > "$manifest.tmp"
mv "$manifest.tmp" "$manifest"

if [[ -e "$dest" ]]; then
  action="Updated"
  old="$(mktemp -d "$skills_dir/.$NAME.old.XXXXXX")"
  mv "$dest" "$old/"
  mv "$staging" "$dest"
  rm -rf "$old"
else
  action="Installed"
  mv "$staging" "$dest"
fi
trap - EXIT

echo "$action $NAME in $dest"
echo "  warning at $warning tokens, error at $error tokens"
echo "Restart Claude Code to load it."
