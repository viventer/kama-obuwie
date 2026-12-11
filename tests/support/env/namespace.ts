import { redisDb } from "../../infra/srh-tokens.gen";

/**
 * Namespace per (slot, worker). No side effects: safe to import from tests and helpers.
 * projectId demo-kama-s<slot>-w<worker>, Redis database slot*9+worker (SRH token s<slot>w<worker>).
 */
const slot = Number(process.env.TEST_SLOT);
const worker = Number(process.env.VITEST_POOL_ID);
if (!Number.isInteger(slot) || slot < 0 || slot > 15) {
  throw new Error(
    "TEST_SLOT (0..15) is not set. Run through `npm run test:int` or `npm run test:sandbox` (scripts/test/run.sh).",
  );
}
if (!Number.isInteger(worker) || worker < 1 || worker > 8) {
  throw new Error(
    `VITEST_POOL_ID must be 1..8 (got: ${process.env.VITEST_POOL_ID ?? "unset"}); maxWorkers <= 8.`,
  );
}

export const testNamespace = {
  slot,
  worker,
  projectId: `demo-kama-s${slot}-w${worker}`,
  redisDb: redisDb(slot, worker),
} as const;
