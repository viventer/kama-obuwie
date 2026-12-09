import { redisDb } from "../../infra/srh-tokens.gen";

/**
 * Przestrzeń nazw per (slot, worker). Bez efektów ubocznych: można importować z testów i helperów.
 * projectId demo-kama-s<slot>-w<worker>, baza Redis slot*9+worker (token SRH s<slot>w<worker>).
 */
const slot = Number(process.env.TEST_SLOT);
const worker = Number(process.env.VITEST_POOL_ID);
if (!Number.isInteger(slot) || slot < 0 || slot > 15) {
  throw new Error("TEST_SLOT (0..15) nie ustawiony. Uruchamiaj przez `npm run test:int` (scripts/test/run.sh).");
}
if (!Number.isInteger(worker) || worker < 1 || worker > 8) {
  throw new Error(`VITEST_POOL_ID musi być 1..8 (jest: ${process.env.VITEST_POOL_ID ?? "brak"}); maxWorkers <= 8.`);
}

export const testNamespace = {
  slot,
  worker,
  projectId: `demo-kama-s${slot}-w${worker}`,
  redisDb: redisDb(slot, worker),
} as const;
