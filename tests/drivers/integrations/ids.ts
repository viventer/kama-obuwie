import { randomBytes } from "node:crypto";

/**
 * Prefiks danych sandboksa `KT-<runId>-` (docs/refactor/stage-1-test-infra.md).
 * `tests/support/ids.ts` nie istnieje, a katalog support jest zamrożony, więc helper zostaje tutaj.
 * Jeden identyfikator na proces: sprzątanie trafia tylko w oferty tego przebiegu.
 */
function utcStamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}T${p(date.getUTCHours())}${p(date.getUTCMinutes())}`;
}

export const runId = `${utcStamp()}-${randomBytes(2).toString("hex")}`;

export function sandboxDataPrefix(): string {
  return `KT-${runId}-`;
}

const OWN_PREFIX = /^KT-\d{4}T\d{4}-[0-9a-f]{4}-/;

export function assertOwnSandboxPrefix(prefix: string): void {
  if (!OWN_PREFIX.test(prefix)) {
    throw new Error("Prefiks oferty musi mieć postać KT-<runId>- z tego przebiegu");
  }
}
