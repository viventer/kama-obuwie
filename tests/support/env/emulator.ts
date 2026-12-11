import { generateKeyPairSync } from "node:crypto";
import { srhToken } from "../../infra/srh-tokens.gen";
import { testNamespace } from "./namespace";

/**
 * Variables that point the app at this worker's local emulators and SRH database.
 * Shared by the int and sandbox setup files. The namespace is per (slot, Vitest worker),
 * so concurrent workers never touch each other's Firestore, Auth, Storage or Redis data.
 */
export function emulatorEnv(apiKey: string): Record<string, string> {
  const { projectId, slot, worker } = testNamespace;
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  return {
    NODE_ENV: "test",
    NEXT_PUBLIC_NODE_ENV: "test",
    GCLOUD_PROJECT: projectId,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${projectId}.appspot.com`,
    NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: `test@${projectId}.iam.gserviceaccount.com`,
    NEXT_PUBLIC_FIREBASE_API_KEY: apiKey,
    FIREBASE_PRIVATE_KEY: privateKey,
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:20901",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:20902",
    FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:20903",
    UPSTASH_REDIS_URL: "http://127.0.0.1:20905",
    UPSTASH_REDIS_TOKEN: srhToken(slot, worker),
  };
}
