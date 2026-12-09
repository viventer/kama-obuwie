import { generateKeyPairSync } from "node:crypto";
import { afterAll, beforeAll } from "vitest";
import { srhToken } from "../../infra/srh-tokens.gen";
import { assertIntEnv, assertNodeVersion, INT_ENV_ALLOWLIST } from "./guards";
import { testNamespace } from "./namespace";

assertNodeVersion();

/**
 * Env warstwy `int` (setupFile, przed importem kodu aplikacji). Nie czytamy plików .env*.
 *
 * Środowisko procesu jest najpierw ZAWĘŻANE do allowlisty (nic z powłoki, np. klucze produkcyjne, nie przecieka),
 * potem ustawiane na wartości testowe, potem sprawdzane przez `assertIntEnv`.
 *
 * Dane: czyszczone RAZ NA PLIK testowy (beforeAll/afterAll), nie przed każdym testem. Testy w jednym pliku
 * współdzielą dane: używaj unikalnych id albo wołaj `wipeAll()` we własnym beforeEach. Nie zakładaj
 * rozmiarów kolekcji między testami.
 */
const slot = testNamespace.slot;
const worker = testNamespace.worker;
const projectId = testNamespace.projectId;
const DEAD = "http://127.0.0.1:9";
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

// Wartości odziedziczone z powłoki nie mogą przeciekać do testów: zostaje tylko allowlista.
for (const name of Object.keys(process.env)) {
  if (!INT_ENV_ALLOWLIST.some((rule) => (typeof rule === "string" ? rule === name : rule.test(name)))) delete process.env[name];
}

Object.assign(process.env, {
  NODE_ENV: "test",
  NEXT_PUBLIC_NODE_ENV: "test",
  GCLOUD_PROJECT: projectId,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${projectId}.appspot.com`,
  NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: `test@${projectId}.iam.gserviceaccount.com`,
  NEXT_PUBLIC_FIREBASE_API_KEY: "int-dummy-api-key",
  FIREBASE_PRIVATE_KEY: privateKey,
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:20901",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:20902",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:20903",
  UPSTASH_REDIS_URL: "http://127.0.0.1:20905",
  UPSTASH_REDIS_TOKEN: srhToken(slot, worker),
  // Klucze podpisu publicznego `qstash dev` (te same co w compose.yaml dev-stacku).
  // Zamknięty port: bez tego @upstash/qstash wraca do https://qstash.upstash.io.
  QSTASH_URL: DEAD,
  QSTASH_TOKEN: "int-dummy",
  QSTASH_CURRENT_SIGNING_KEY: "sig_7kYjw48mhY7kAjqNGcy6cr29RJ6r",
  QSTASH_NEXT_SIGNING_KEY: "sig_5ZB6DVzB1wjE8S6rZ7eenA8Pdnhs",
  // Integracje zewnętrzne: zamknięty port = prawdziwe żądanie i prawdziwy błąd połączenia.
  NEXT_PUBLIC_BASE_URL: "http://localhost:3000",
  INTERNAL_BASE_URL: "http://127.0.0.1:9",
  NEXT_PUBLIC_ALLEGRO_API_BASE_URL: DEAD,
  NEXT_PUBLIC_ALLEGRO_BASE_URL: DEAD,
  NEXT_PUBLIC_P24_BASE_URL: DEAD,
  NEXT_PUBLIC_P24_API_BASE_URL: DEAD,
  NEXT_PUBLIC_INPOST_API_BASE_URL: DEAD,
  INPOST_API_SHIPX: DEAD,
  RESEND_API_KEY: "re_test_dummy",
  RESEND_BASE_URL: DEAD,
});

assertIntEnv();

// Czyszczenie na starcie jest ważniejsze (działa po przerwanym przebiegu); na końcu nie trzymamy danych w emulatorze.
beforeAll(async () => {
  const { wipeAll } = await import("../firebase");
  await wipeAll();
});
afterAll(async () => {
  const { wipeAll } = await import("../firebase");
  await wipeAll();
});
