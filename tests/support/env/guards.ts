/**
 * Test run guards. They throw (abort the run) instead of failing a single test.
 */
import {
  assertDevStackIsIsolated,
  DEV_FIREBASE_PROJECT_IDS,
} from "../../../src/lib/devStackGuard";

const REQUIRED_NODE_MAJOR = 22;

export function assertNodeVersion(
  version: string = process.versions.node,
): void {
  const major = Number(version.split(".")[0]);
  if (major !== REQUIRED_NODE_MAJOR) {
    throw new Error(
      `Tests require Node ${REQUIRED_NODE_MAJOR} (found ${version}). ` +
        `Run: nvm use ${REQUIRED_NODE_MAJOR} (the host default is another major, on which firebase-admin and next build do not work).`,
    );
  }
}

/**
 * Environment variables the `int` layer keeps from the shell (the rest is removed in env/int.ts).
 * Node/Vitest/npm need NODE_*, VITEST*, npm_*; the rest is shell and locale basics.
 */
export const INT_ENV_ALLOWLIST: readonly (string | RegExp)[] = [
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "LANG",
  /^LC_/,
  "TERM",
  "TMPDIR",
  "TZ",
  "PWD",
  "CI",
  "TEST_SLOT",
  /^VITEST/,
  /^NODE_/,
  /^npm_/,
];

/** Integration variables that may exist in int only as test values set in env/int.ts. */
const FORBIDDEN_PREFIXES = [/^GOOGLE_MERCHANT_/, /^AL1_/, /^ALLEGRO_/, /^P24_/];

/** Hosts of real Google and Upstash services: no env variable of the int layer may point to them. */
const REAL_ENDPOINT = /(googleapis\.com|upstash\.io|firebaseio\.com)/i;

/**
 * Guard of the `int` layer: emulators (127.0.0.1), a `demo-*` project, local Redis, no real endpoints.
 * Throws instead of failing a test, because the rest of the run could touch real data.
 */
export function assertIntEnv(env: NodeJS.ProcessEnv = process.env): void {
  const problems: string[] = [];
  for (const name of [
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
  ]) {
    if (!env[name]?.startsWith("127.0.0.1:"))
      problems.push(
        `${name} must point to 127.0.0.1:<port> (got: ${env[name] ?? "unset"})`,
      );
  }
  if (!env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")) {
    problems.push(
      `projectId must start with demo- (got: ${env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "unset"})`,
    );
  }
  if (env.FIRESTORE_DATABASE_ID)
    problems.push("FIRESTORE_DATABASE_ID must not be set in int");
  if (!env.UPSTASH_REDIS_URL?.startsWith("http://127.0.0.1:")) {
    problems.push(
      `UPSTASH_REDIS_URL must be http://127.0.0.1:<port> (got: ${env.UPSTASH_REDIS_URL ?? "unset"})`,
    );
  }
  if (!env.QSTASH_URL?.startsWith("http://127.0.0.1:")) {
    problems.push(
      `QSTASH_URL must be http://127.0.0.1:<port> (got: ${env.QSTASH_URL ?? "unset"})`,
    );
  }
  if (env.RESEND_API_KEY !== "re_test_dummy")
    problems.push("RESEND_API_KEY must be the test value re_test_dummy");
  for (const [name, value] of Object.entries(env)) {
    if (value && FORBIDDEN_PREFIXES.some((re) => re.test(name)))
      problems.push(`${name} must not be set in int`);
    if (value && REAL_ENDPOINT.test(value))
      problems.push(
        `${name} points to a real endpoint (${REAL_ENDPOINT.exec(value)?.[0]})`,
      );
  }
  if (problems.length > 0) {
    throw new Error(
      `Int environment rejected (protection against real services):\n- ${problems.join("\n- ")}`,
    );
  }
}

const SANDBOX_URLS = [
  "NEXT_PUBLIC_ALLEGRO_BASE_URL",
  "NEXT_PUBLIC_ALLEGRO_API_BASE_URL",
  "NEXT_PUBLIC_P24_BASE_URL",
  "NEXT_PUBLIC_P24_API_BASE_URL",
] as const;

/**
 * Guard of the `sandbox` layer: emulators and a `demo-*` project, Redis on 127.0.0.1, sandbox URLs, non-production mode.
 * Throws instead of failing a test, because the rest of the run could touch real data.
 */
export function assertSandboxEnv(env: NodeJS.ProcessEnv = process.env): void {
  const problems: string[] = [];
  for (const name of [
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
  ]) {
    if (!env[name]?.startsWith("127.0.0.1:"))
      problems.push(
        `${name} must point to 127.0.0.1:<port> (got: ${env[name] ?? "unset"})`,
      );
  }
  if (!env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")) {
    problems.push(
      `projectId must start with demo- (got: ${env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "unset"})`,
    );
  }
  if (env.FIRESTORE_DATABASE_ID)
    problems.push("FIRESTORE_DATABASE_ID must not be set in sandbox");
  if (!env.UPSTASH_REDIS_URL?.startsWith("http://127.0.0.1:")) {
    problems.push(
      `UPSTASH_REDIS_URL must be http://127.0.0.1:<port> (got: ${env.UPSTASH_REDIS_URL ?? "unset"})`,
    );
  }
  if (!env.QSTASH_URL?.startsWith("http://127.0.0.1:")) {
    problems.push(
      `QSTASH_URL must be http://127.0.0.1:<port> (got: ${env.QSTASH_URL ?? "unset"})`,
    );
  }
  if (env.NEXT_PUBLIC_NODE_ENV === "production")
    problems.push("NEXT_PUBLIC_NODE_ENV must not be production");
  for (const name of SANDBOX_URLS) {
    if (!env[name] || !/sandbox/i.test(env[name]))
      problems.push(`${name} must point to a sandbox`);
  }
  if (
    env.NEXT_PUBLIC_INPOST_API_BASE_URL &&
    !/sandbox/i.test(env.NEXT_PUBLIC_INPOST_API_BASE_URL)
  ) {
    problems.push(
      "NEXT_PUBLIC_INPOST_API_BASE_URL must point to a sandbox or be empty",
    );
  }
  for (const [name, value] of Object.entries(env)) {
    if (value && /upstash\.io/i.test(value))
      problems.push(`${name} points to upstash.io`);
  }
  if (problems.length > 0) {
    throw new Error(
      `Sandbox environment rejected:\n- ${problems.join("\n- ")}`,
    );
  }
}
