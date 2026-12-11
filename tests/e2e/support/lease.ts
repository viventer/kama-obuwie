import { spawnSync } from "node:child_process";
import { DATABASE_ID, SLOT } from "./constants";

/** Runs the lease script and trusts its exit code. A failed lease is never retried or refreshed here. */
export function leaseAllegroToken(): void {
  const args = [
    "--import",
    "tsx",
    "scripts/test/allegro-token-lease.ts",
    "--target",
    "firestore",
    "--database",
    DATABASE_ID,
  ];
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: { ...process.env, TEST_SLOT: SLOT },
  });
  if (result.status !== 0)
    throw new Error(
      `Allegro token lease failed (exit ${result.status ?? result.signal}).`,
    );
}
