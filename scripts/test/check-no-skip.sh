#!/usr/bin/env bash
# Odrzuca w testach .skip/.only/.todo/.fixme/xit/xdescribe/fit/fdescribe oraz it.fails poza helperem knownBug.
# Mechanizm "znany błąd" (tests/support/known-bug.ts) jest jedynym miejscem, gdzie wolno użyć .fails.
set -euo pipefail
cd "$(dirname "$0")/../.."

[ -d tests ] || { echo "test:check: brak katalogu tests/"; exit 1; }

banned='\b(it|test|describe|suite)\.(skip|only|todo|fixme|skipIf|runIf)\b|\b(xit|xtest|xdescribe|fit|fdescribe)\s*\(|\btest\.(fail|fixme)\s*\('
fails='\b(it|test|describe)\.fails\b'

status=0
if grep -rnE --include='*.ts' --include='*.tsx' "$banned" tests; then
  echo "test:check: zakazane .skip/.only/.todo/.fixme/xit (patrz docs/refactor/stage-1-test-infra.md §8)" >&2
  status=1
fi
if grep -rnE --include='*.ts' --include='*.tsx' --exclude='known-bug.ts' "$fails" tests; then
  echo "test:check: it.fails tylko w tests/support/known-bug.ts, użyj knownBug()" >&2
  status=1
fi
[ "$status" -eq 0 ] && echo "test:check: OK"
exit "$status"
