import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const ROOT = process.cwd();

export function readEnvFile(name: string): Record<string, string> {
  let text: string;
  try {
    text = readFileSync(resolve(ROOT, name), "utf8");
  } catch {
    return {};
  }
  const entries: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (match) entries[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return entries;
}

function required(
  env: Record<string, string>,
  key: string,
  file: string,
): string {
  const value = env[key];
  if (!value)
    throw new Error(
      `${file} has no ${key}. Run devbucket up (or scripts/dev-stack.sh up --own-db) first.`,
    );
  return value;
}

const stackEnv = readEnvFile(".env");
const localEnv = readEnvFile(".env.local");

export const PROJECT_ID = "kama-obuwie-ap";
// APP_PORT comes from scripts/dev-stack.sh, DEVBUCKET_PORT_WEB from DevBucket.
export const BASE_URL = `http://localhost:${stackEnv.APP_PORT || required(stackEnv, "DEVBUCKET_PORT_WEB", ".env")}`;
export const COMPOSE_PROJECT = required(
  stackEnv,
  "COMPOSE_PROJECT_NAME",
  ".env",
);
export const SLOT =
  process.env.TEST_SLOT ?? required(stackEnv, "DEV_SLOT", ".env");
/** Empty when the stack uses the shared (default) database; the guard refuses it. */
export const DATABASE_ID = localEnv.FIRESTORE_DATABASE_ID ?? "";

export const ADMIN_UID = `${DATABASE_ID}-admin`;
export const ADMIN_EMAIL = `${DATABASE_ID}-admin@example.com`;
export const STORAGE_STATE = "test-results/e2e-admin.json";
export const STORAGE_OBJECT = `e2e/${DATABASE_ID.replace(/^e2e-/, "")}/thumbnail.png`;

export const MAIL_SINK = "delivered@resend.dev";
export const BRAND = "E2eBut";
export const CATEGORY_ID = "e2e-category-polbuty";
export const PRODUCT_ID = "e2e-product-MC-E2E-1";
export const SECOND_PRODUCT_ID = "e2e-product-MC-E2E-2";
