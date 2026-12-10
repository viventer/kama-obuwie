import { readFileSync } from "node:fs";
import { devEnvFilePath, parseEnvFile } from "../../../scripts/test/allegro-token-lease";
import { DATABASE_ID, PROJECT_ID } from "./constants";

const FIREBASE_KEYS = [
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "FIREBASE_PRIVATE_KEY",
  "NEXT_PUBLIC_FIREBASE_API_KEY",
] as const;

const STRIP = [
  "FIRESTORE_EMULATOR_HOST",
  "FIREBASE_AUTH_EMULATOR_HOST",
  "FIREBASE_STORAGE_EMULATOR_HOST",
  "FIRESTORE_DATABASE_ID",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "UPSTASH_REDIS_URL",
  "UPSTASH_REDIS_TOKEN",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
];

export function assertNode22(): void {
  const version = process.versions.node;
  if (Number(version.split(".")[0]) !== 22) {
    throw new Error(`E2E wymaga Node 22 (wykryto ${version}).`);
  }
}

/** Odmowa przy (default) i przy każdej nazwie innej niż baza tego etapu. */
export function assertDatabaseId(id: string | undefined): void {
  if (id !== DATABASE_ID) {
    throw new Error(`Odmowa: baza Firestore musi być dokładnie ${DATABASE_ID} (jest: ${id ?? "brak"}).`);
  }
}

/**
 * Czyta z .env.dev tylko klucze Admin SDK i API key logowania.
 * Nie ładuje .env.local (chmurowy Upstash) i nie ustawia emulatorów.
 */
export function applyE2eEnv(): void {
  assertNode22();
  for (const name of STRIP) delete process.env[name];
  const file = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
  const missing = FIREBASE_KEYS.filter((key) => !file[key]);
  if (missing.length > 0) {
    throw new Error(`W .env.dev brakuje kluczy Firebase: ${missing.join(", ")}.`);
  }
  if (file.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== PROJECT_ID) {
    throw new Error(`Odmowa: projekt Firebase musi być ${PROJECT_ID}.`);
  }
  for (const key of FIREBASE_KEYS) process.env[key] = file[key];
  assertDatabaseId(DATABASE_ID);
  process.env.FIRESTORE_DATABASE_ID = DATABASE_ID;
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("Odmowa: FIRESTORE_EMULATOR_HOST jest ustawione.");
  }
}
