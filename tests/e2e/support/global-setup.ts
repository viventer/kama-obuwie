import { spawnSync } from "node:child_process";

/**
 * Playwright kompiluje ten plik sam i nie rozwiązuje aliasu `@/`.
 * Seed i Admin SDK idą osobnym procesem Node 22 przez tsx.
 */
export default function globalSetup(): void {
  const result = spawnSync(process.execPath, ["--import", "tsx", "tests/e2e/support/prepare.ts"], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error(`Przygotowanie E2E zakończyło się kodem ${result.status ?? "sygnał"}.`);
  }
}
