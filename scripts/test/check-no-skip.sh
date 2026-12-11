#!/usr/bin/env bash
# Rejects .skip/.only/.todo/.fixme/xit/xdescribe/fit/fdescribe and it.fails (outside the knownBug helper) in tests.
# The "known bug" mechanism (tests/support/known-bug.ts) is the only place where .fails is allowed.
set -euo pipefail
cd "$(dirname "$0")/../.."

[ -d tests ] || { echo "test:check: tests/ directory is missing"; exit 1; }

banned='\b(it|test|describe|suite)\.(skip|only|todo|fixme|skipIf|runIf)\b|\b(xit|xtest|xdescribe|fit|fdescribe)\s*\(|\btest\.(fail|fixme)\s*\('
fails='\b(it|test|describe)\.fails\b'

status=0
if grep -rnE --include='*.ts' --include='*.tsx' "$banned" tests; then
  echo "test:check: .skip/.only/.todo/.fixme/xit are banned (see docs/refactor/stage-1-test-infra.md §8)" >&2
  status=1
fi
if grep -rnE --include='*.ts' --include='*.tsx' --exclude='known-bug.ts' "$fails" tests; then
  echo "test:check: it.fails only in tests/support/known-bug.ts, use knownBug()" >&2
  status=1
fi
[ "$status" -eq 0 ] && echo "test:check: OK"
exit "$status"
