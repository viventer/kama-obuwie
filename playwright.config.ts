import { defineConfig } from "@playwright/test";
import { BASE_URL } from "./tests/e2e/support/constants";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "*.spec.ts",
  globalSetup: "./tests/e2e/support/global-setup.ts",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    viewport: { width: 1280, height: 800 },
  },
});
