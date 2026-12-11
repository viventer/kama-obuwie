import { spawnSync } from "node:child_process";
import { afterAll, beforeAll } from "vitest";
import { testNamespace } from "../../support/env/namespace";
import { wipeAll } from "../../support/firebase";

const EMULATOR_VARIABLES = [
  "FIRESTORE_EMULATOR_HOST",
  "FIREBASE_AUTH_EMULATOR_HOST",
  "FIREBASE_STORAGE_EMULATOR_HOST",
  // firebase-admin copies the variable above into this one.
  "STORAGE_EMULATOR_HOST",
  "FIRESTORE_DATABASE_ID",
];

/** Copies the shared AL1 access token into this worker's emulator project. Never refreshes the refresh token. */
function leaseAllegroToken(): void {
  const env = { ...process.env };
  for (const name of EMULATOR_VARIABLES) delete env[name];
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/test/allegro-token-lease.ts",
      "--target",
      "emulator",
      "--database",
      testNamespace.projectId,
    ],
    { encoding: "utf8", env, cwd: process.cwd() },
  );
  if (result.status !== 0) {
    throw new Error(
      `Allegro token lease failed: ${result.stderr.trim() || `exit code ${result.status}`}`,
    );
  }
}

/**
 * Wipes this worker's emulator namespace around the file. Only tests that keep state call it,
 * the others never touch the emulator. The Allegro token lease is written after the wipe, which would delete it.
 */
export function useEmulatorState(
  options: { allegroLease?: boolean } = {},
): void {
  beforeAll(async () => {
    await wipeAll();
    if (options.allegroLease) leaseAllegroToken();
  });
  afterAll(wipeAll);
}
