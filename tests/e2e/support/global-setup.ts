import { spawnSync } from "node:child_process";

/** Playwright compiles this file itself and does not resolve the `@/` alias, so the seed runs in a separate tsx process. */
export default function globalSetup(): void {
  const result = spawnSync(
    process.execPath,
    [
      // The app code it imports is "server-only"; without this condition Node treats it as client code.
      "--conditions=react-server",
      "--import",
      "tsx",
      "tests/e2e/support/prepare.ts",
    ],
    {
      cwd: process.cwd(),
      stdio: "inherit",
      env: process.env,
    },
  );
  if (result.status !== 0) {
    throw new Error(
      `E2E preparation exited with ${result.status ?? "a signal"}.`,
    );
  }
}
