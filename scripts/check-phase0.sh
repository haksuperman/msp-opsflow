#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
for path in README.md SECURITY.md .gitignore .env.example docs/phase-0-preflight.md docs/mvp-design.md deploy/README.md db/README.md workflows/README.md fixtures/intake-manual.synthetic.json; do
  test -s "$path" || { printf 'Missing or empty: %s\n' "$path" >&2; exit 1; }
done
for path in .env .env.local private/example config/local/example exports/workflow.json credentials.pem; do
  git check-ignore -q --no-index -- "$path" || { printf 'Missing ignore rule: %s\n' "$path" >&2; exit 1; }
done
if git check-ignore -q --no-index .env.example; then
  printf '.env.example must be trackable\n' >&2
  exit 1
fi
python3 -m json.tool fixtures/intake-manual.synthetic.json >/dev/null
git diff --cached --check
printf 'Phase 0 structure, gitignore, synthetic JSON and staged diff checks passed.\n'
