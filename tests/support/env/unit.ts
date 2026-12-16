import { assertNodeVersion } from "./guards";

assertNodeVersion();

/**
 * Env of the `unit` layer: dummies, and every host/URL points to the closed port 127.0.0.1:9,
 * so accidental I/O fails at once with a loud ECONNREFUSED instead of network traffic.
 * No .env* file is read. This file must be a setupFile (runs before app code is imported).
 */
const DEAD = "127.0.0.1:9";

const env: Record<string, string> = {
  NODE_ENV: "test",
  FIRESTORE_EMULATOR_HOST: DEAD,
  FIREBASE_AUTH_EMULATOR_HOST: DEAD,
  FIREBASE_STORAGE_EMULATOR_HOST: DEAD,
  UPSTASH_REDIS_URL: `http://${DEAD}`,
  UPSTASH_REDIS_REST_URL: `http://${DEAD}`,
  UPSTASH_REDIS_TOKEN: "unit-dummy",
  UPSTASH_REDIS_REST_TOKEN: "unit-dummy",
  RESEND_API_KEY: "re_test_dummy",
  RESEND_BASE_URL: `http://${DEAD}`,
  AI_GATEWAY_BASE_URL: `http://${DEAD}`,
};

for (const [key, value] of Object.entries(env)) {
  process.env[key] = value;
}
