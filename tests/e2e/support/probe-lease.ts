import { readFileSync } from "node:fs";
import { devEnvFilePath, parseEnvFile } from "../../../scripts/test/allegro-token-lease";
import { PROJECT_ID } from "./constants";

for (const name of [
  "FIRESTORE_EMULATOR_HOST",
  "FIREBASE_AUTH_EMULATOR_HOST",
  "FIREBASE_STORAGE_EMULATOR_HOST",
  "FIRESTORE_DATABASE_ID",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "UPSTASH_REDIS_URL",
  "UPSTASH_REDIS_TOKEN",
]) {
  delete process.env[name];
}

const file = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
for (const key of [
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "FIREBASE_PRIVATE_KEY",
] as const) {
  if (!file[key]) {
    console.log("probe-error");
    process.exit(1);
  }
  process.env[key] = file[key];
}
if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== PROJECT_ID) {
  console.log("probe-error");
  process.exit(1);
}

async function main(): Promise<void> {
  const { adminDB } = await import("@/firebase/firebaseAdmin");
  if (adminDB.databaseId && adminDB.databaseId !== "(default)") {
    console.log("probe-error");
    process.exit(1);
  }
  const snapshot = await adminDB.collection("allegroAuthData").doc("tokens").get();
  const stored: unknown = snapshot.data()?.AL1;
  const record = stored && typeof stored === "object" ? (stored as { accessToken?: unknown; expiresAt?: unknown }) : {};
  const now = Math.floor(Date.now() / 1000);
  if (typeof record.accessToken !== "string" || typeof record.expiresAt !== "number" || record.expiresAt <= now) {
    console.log("refresh");
  } else if (record.expiresAt - now < 45 * 60) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Warsaw",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(record.expiresAt * 1000));
    const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
    const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
    console.log(`too-soon ${hour}:${minute}`);
  } else {
    console.log("copy");
  }
}

main().catch(() => {
  console.log("probe-error");
  process.exit(1);
});
