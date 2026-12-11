import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, realpathSync } from "node:fs";
import {
  devEnvFilePath,
  parseEnvFile,
} from "../../../scripts/test/allegro-token-lease";
import {
  COMPOSE_PROJECT,
  DATABASE_ID,
  MAIL_SINK,
  PROJECT_ID,
  ROOT,
  readEnvFile,
} from "./constants";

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

export function assertDatabaseId(id: string): void {
  if (!/^e2e-[a-z0-9-]+$/.test(id)) {
    throw new Error(
      `Refusing: the stack database must match ^e2e- (got: ${id || "(default)"}).`,
    );
  }
}

/** The running app container must belong to this worktree: right Compose project, working_dir and /app mount. */
export function assertOwnContainer(root: string, project: string): void {
  const ids = execFileSync(
    "docker",
    [
      "ps",
      "-q",
      "--filter",
      `label=com.docker.compose.project=${project}`,
      "--filter",
      "label=com.docker.compose.service=app",
    ],
    { encoding: "utf8" },
  )
    .split("\n")
    .filter(Boolean);
  if (ids.length !== 1) {
    throw new Error(
      `Refusing: expected one running app container of Compose project ${project}, found ${ids.length}.`,
    );
  }
  const format =
    '{{index .Config.Labels "com.docker.compose.project.working_dir"}}|{{range .Mounts}}{{if eq .Destination "/app"}}{{.Source}}{{end}}{{end}}';
  const [workingDir = "", mountSource = ""] = execFileSync(
    "docker",
    ["inspect", "-f", format, ids[0]],
    { encoding: "utf8" },
  )
    .trim()
    .split("|");
  const here = realpathSync(root);
  for (const path of [workingDir, mountSource]) {
    if (!path || realpathSync(path) !== here) {
      throw new Error(
        `Refusing: the app container of ${project} belongs to ${path || "an unknown directory"}, not to ${here}.`,
      );
    }
  }
}

/** Outside production the app sends every order e-mail to EMAIL_NONPROD_RECIPIENT; unset means a real inbox. */
export function ensureMailSink(): void {
  const local = readEnvFile(".env.local");
  if (local.NEXT_PUBLIC_NODE_ENV === "production")
    throw new Error(
      "Refusing: .env.local sets NEXT_PUBLIC_NODE_ENV=production.",
    );
  if (!local.EMAIL_NONPROD_RECIPIENT) {
    appendFileSync(
      `${ROOT}/.env.local`,
      `\nEMAIL_NONPROD_RECIPIENT=${MAIL_SINK}\n`,
    );
  } else if (!local.EMAIL_NONPROD_RECIPIENT.endsWith("@resend.dev")) {
    throw new Error(
      "Refusing: EMAIL_NONPROD_RECIPIENT in .env.local is not a @resend.dev sink address.",
    );
  }
}

/** Reads only the Admin SDK keys and the login API key from .env.dev; never the cloud Upstash or emulators. */
export function applyE2eEnv(): void {
  for (const name of STRIP) delete process.env[name];
  const file = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
  const missing = FIREBASE_KEYS.filter((key) => !file[key]);
  if (missing.length > 0)
    throw new Error(`.env.dev lacks Firebase keys: ${missing.join(", ")}.`);
  if (file.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== PROJECT_ID)
    throw new Error(`Refusing: the Firebase project must be ${PROJECT_ID}.`);
  for (const key of FIREBASE_KEYS) process.env[key] = file[key];
  process.env.FIRESTORE_DATABASE_ID = DATABASE_ID;
}

/** Everything that must hold before the first write, FLUSHALL or restart. */
export function assertSafeToWipe(): void {
  assertDatabaseId(DATABASE_ID);
  assertOwnContainer(ROOT, COMPOSE_PROJECT);
  ensureMailSink();
  applyE2eEnv();
}
