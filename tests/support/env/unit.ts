import { assertNodeVersion } from "./guards";

assertNodeVersion();

/**
 * Env warstwy `unit`: atrapy + wszystkie hosty/URL-e wskazują zamknięty port 127.0.0.1:9,
 * więc przypadkowe I/O kończy się natychmiast głośnym ECONNREFUSED zamiast ruchu w sieci.
 * Nie czytamy żadnych plików .env*. Ten plik musi być setupFile (przed importem kodu aplikacji).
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
};

for (const [key, value] of Object.entries(env)) {
  process.env[key] = value;
}
