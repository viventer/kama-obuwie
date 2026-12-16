import { afterAll, beforeAll, beforeEach } from "vitest";
import { emulatorEnv } from "./emulator";
import { assertIntEnv, assertNodeVersion, INT_ENV_ALLOWLIST } from "./guards";

assertNodeVersion();

/**
 * Env of the `int` layer (setup file, runs before app code is imported). No .env* file is read.
 *
 * The process env is first NARROWED to an allowlist (nothing from the shell, e.g. production keys, leaks in),
 * then set to test values, then checked by `assertIntEnv`.
 *
 * Data is wiped ONCE PER TEST FILE (beforeAll/afterAll), not before each test. Tests in one file share data:
 * use unique ids or call `wipeAll()` in your own beforeEach. Do not assume collection sizes across tests.
 */
const DEAD = "http://127.0.0.1:9";

// Values inherited from the shell must not leak into tests: only the allowlist stays.
for (const name of Object.keys(process.env)) {
  if (
    !INT_ENV_ALLOWLIST.some((rule) =>
      typeof rule === "string" ? rule === name : rule.test(name),
    )
  )
    delete process.env[name];
}

Object.assign(process.env, emulatorEnv("int-dummy-api-key"), {
  // Public signing keys of `qstash dev` (same as in the dev stack compose.yaml).
  // Closed port: without it @upstash/qstash falls back to https://qstash.upstash.io.
  QSTASH_URL: DEAD,
  QSTASH_TOKEN: "int-dummy",
  QSTASH_CURRENT_SIGNING_KEY: "sig_7kYjw48mhY7kAjqNGcy6cr29RJ6r",
  QSTASH_NEXT_SIGNING_KEY: "sig_5ZB6DVzB1wjE8S6rZ7eenA8Pdnhs",
  // A closed port means a real request and a real connection error.
  NEXT_PUBLIC_BASE_URL: "http://localhost:3000",
  INTERNAL_BASE_URL: DEAD,
  NEXT_PUBLIC_P24_BASE_URL: DEAD,
  RESEND_API_KEY: "re_test_dummy",
  AI_GATEWAY_API_KEY: "int-dummy",
  AI_GATEWAY_BASE_URL: DEAD,
  CUTOUT_SERVICE_URL: DEAD,
});

assertIntEnv();

// P24, Resend, InPost and Allegro answer from one local server. It sets their URLs, so it starts after the checks
// and before the app is imported (Resend reads its URL when its module loads).
const { fake } = await import("../../drivers/fakeServices");
beforeEach(() => fake.reset());
afterAll(() => fake.close());

// Wiping at the start matters more (it recovers an interrupted run); nothing is left in the emulator at the end.
beforeAll(async () => {
  const { wipeAll } = await import("../firebase");
  await wipeAll();
});
afterAll(async () => {
  const { wipeAll } = await import("../firebase");
  await wipeAll();
});
