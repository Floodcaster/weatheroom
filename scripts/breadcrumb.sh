#!/usr/bin/env bash
# Write a mechanical breadcrumbs snapshot (git state) and refresh plans/ copies.
# Agent-authored snapshots are richer; this keeps the trail alive between them.
# Called by a session-only loop at :13 and :43. Commits locally; push is manual.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

ts="$(date -u +%Y%m%d-%H%MZ)"
out="breadcrumbs/${ts}.md"
last="$(ls breadcrumbs/2*.md 2>/dev/null | tail -1 || true)"

cp docs/DESIGN.md breadcrumbs/plans/DESIGN.md

{
  echo "# $(date -u '+%Y-%m-%d %H:%MZ') · weatheroom · mechanical snapshot"
  echo
  echo "## Since last snapshot"
  echo
  if [ -n "$last" ]; then
    echo "Last snapshot: \`$last\`. Commits since:"
    git log --oneline "$last"..HEAD -- 2>/dev/null | sed 's/^/- /' || true
    git log --oneline --since="$(git log -1 --format=%cI "$last" 2>/dev/null || echo '1 hour ago')" | sed 's/^/- /'
  else
    echo "First snapshot."
  fi
  echo
  echo "## Working tree"
  echo
  git status --short | sed 's/^/    /' || echo "    clean"
  echo
  echo "## Branch"
  echo
  git branch --show-current
} > "$out"

git add breadcrumbs/ scripts/breadcrumb.sh
git commit -m "breadcrumbs: ${ts}" --quiet
echo "$out"
