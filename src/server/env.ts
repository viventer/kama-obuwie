import "server-only";
import { z } from "zod";

// One validated source of server environment variables, one schema per group.
// A group is checked on first use. `register()` in instrumentation.ts checks all
// of them when the server starts. Errors name variables, never values.
// Values that reach the browser are in `@/lib/public-env`.

const text = z.string().min(1);

const firebaseSchema = z.object({
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: text,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: text,
  FIREBASE_PRIVATE_KEY: text,
  FIREBASE_CLIENT_EMAIL: text,
  // A named database in the dev project; unset means the (default) database.
  FIRESTORE_DATABASE_ID: text.optional(),
});

const redisSchema = z.object({
  UPSTASH_REDIS_URL: text,
  UPSTASH_REDIS_TOKEN: text,
});

// Public values the browser needs. They are inlined at build time, so they are
// only checked here, at server start.
const clientSchema = z.object({
  NEXT_PUBLIC_BASE_URL: text,
  NEXT_PUBLIC_NODE_ENV: text,
  NEXT_PUBLIC_FIREBASE_API_KEY: text,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: text,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: text,
  NEXT_PUBLIC_FIREBASE_APP_ID: text,
  // Empty in dev stacks: analytics stay off.
  NEXT_PUBLIC_ANALYTICS_MEASUREMENT_ID: text.optional(),
});

const coreSchema = z.object({
  ...firebaseSchema.shape,
  ...redisSchema.shape,
  ...clientSchema.shape,
});

const p24Schema = z.object({
  P24_MERCHANT_ID: text,
  P24_API_KEY: text,
  P24_CRC: text,
  NEXT_PUBLIC_P24_API_BASE_URL: text,
  NEXT_PUBLIC_P24_BASE_URL: text,
  NEXT_PUBLIC_BASE_URL: text,
});

const allegroSchema = z.object({
  NEXT_PUBLIC_ALLEGRO_BASE_URL: text,
  NEXT_PUBLIC_ALLEGRO_API_BASE_URL: text,
  ALLEGRO_CLIENT_ID: text,
  ALLEGRO_CLIENT_SECRET: text,
  ALLEGRO_USER_AGENT: text,
  AL1_CLIENT_ID: text,
  AL1_CLIENT_SECRET: text,
  AL1_LOGIN: text,
  RESPONSIBLE_PERSON_NAME: text,
});

const qstashSchema = z.object({
  QSTASH_TOKEN: text,
  QSTASH_CURRENT_SIGNING_KEY: text,
  QSTASH_NEXT_SIGNING_KEY: text,
  NEXT_PUBLIC_BASE_URL: text,
  // Set in dev stacks, where QStash reaches the app over the Compose network.
  INTERNAL_BASE_URL: text.optional(),
});

const resendSchema = z.object({
  RESEND_API_KEY: text,
  // Recipient of every email outside production; a fixed address is the fallback.
  EMAIL_NONPROD_RECIPIENT: text.optional(),
});

const inpostSchema = z.object({
  NEXT_PUBLIC_INPOST_API_BASE_URL: text,
  NEXT_PUBLIC_INPOST_ORGANIZATION_ID: text,
  INPOST_API_SHIPX: text,
  INPOST_GEOWIDGET: text,
});

// Returns and Tracking API of InPost (F8), with other keys than ShipX.
const inpostGlobalSchema = z.object({
  INPOST_GLOBAL_BASE_URL: text,
  INPOST_GLOBAL_CLIENT_ID: text,
  INPOST_GLOBAL_CLIENT_SECRET: text,
  INPOST_GLOBAL_ORGANIZATION_ID: text,
});

const gmcSchema = z.object({
  GOOGLE_MERCHANT_ID: text,
  GOOGLE_MERCHANT_PRIVATE_KEY: text,
  GOOGLE_MERCHANT_CLIENT_EMAIL: text,
  GOOGLE_MERCHANT_DATASOURCE: text,
});

const aiSchema = z.object({
  AI_GATEWAY_API_KEY: text,
  // Set in tests, where a local server stands in for AI Gateway.
  AI_GATEWAY_BASE_URL: text.optional(),
  // Development only: one text model for every task, one the free credits allow (`src/integrations/ai/client.ts`).
  AI_TEXT_MODEL: text.optional(),
});

const cutoutSchema = z.object({
  CUTOUT_SERVICE_URL: text,
});

// B22: the service account email used to live in NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL.
// The old name is read as a fallback for one deployment, then this map goes away.
const FALLBACK_NAMES: Record<string, string> = {
  FIREBASE_CLIENT_EMAIL: "NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL",
};

const warnedNames = new Set<string>();

type Raw = Record<string, string | undefined>;
type Check<T> = { ok: true; data: T } | { ok: false; variables: string[] };

// An empty value counts as not set.
function readEnv(names: string[]): Raw {
  const raw: Raw = {};
  for (const name of names) {
    const fallback = FALLBACK_NAMES[name];
    raw[name] = process.env[name] || undefined;
    if (!raw[name] && fallback && process.env[fallback]) {
      raw[name] = process.env[fallback];
      if (!warnedNames.has(name)) {
        warnedNames.add(name);
        console.warn(`${fallback} is deprecated: set ${name} instead.`);
      }
    }
  }
  return raw;
}

// The result is cached while the variables keep their values.
function createGroup<S extends z.ZodObject>(name: string, schema: S) {
  const names = Object.keys(schema.shape);
  let cached: { key: string; result: Check<z.output<S>> } | undefined;

  function check(): Check<z.output<S>> {
    const raw = readEnv(names);
    const key = names.map((n) => raw[n] ?? "").join("\0");
    if (cached?.key === key) return cached.result;
    const parsed = schema.safeParse(raw);
    const result: Check<z.output<S>> = parsed.success
      ? { ok: true, data: parsed.data }
      : {
          ok: false,
          variables: [
            ...new Set(
              parsed.error.issues.map((issue) => String(issue.path[0])),
            ),
          ],
        };
    cached = { key, result };
    return result;
  }

  return {
    name,
    check,
    get(): z.output<S> {
      const result = check();
      if (!result.ok) {
        throw new Error(
          `Missing environment variables (${name}): ${result.variables.join(", ")}`,
        );
      }
      return result.data;
    },
  };
}

const firebase = createGroup("firebase", firebaseSchema);
const redis = createGroup("redis", redisSchema);
const core = createGroup("core", coreSchema);
const p24 = createGroup("p24", p24Schema);
const allegro = createGroup("allegro", allegroSchema);
const qstash = createGroup("qstash", qstashSchema);
const resend = createGroup("resend", resendSchema);
const inpost = createGroup("inpost", inpostSchema);
const inpostGlobal = createGroup("inpostGlobal", inpostGlobalSchema);
const gmc = createGroup("gmc", gmcSchema);
const ai = createGroup("ai", aiSchema);
const cutout = createGroup("cutout", cutoutSchema);

// Firebase Admin and Redis are separate accessors: the build needs Firebase but not Redis.
export const getFirebaseEnv = firebase.get;
export const getRedisEnv = redis.get;
export const getP24Env = p24.get;
export const getAllegroEnv = allegro.get;
export const getQstashEnv = qstash.get;
export const getResendEnv = resend.get;
export const getInpostEnv = inpost.get;
export const getInpostGlobalEnv = inpostGlobal.get;
export const getGmcEnv = gmc.get;
export const getAiEnv = ai.get;

/** False without the keys: the customer's return form is then closed. */
export const isInpostGlobalConfigured = (): boolean => inpostGlobal.check().ok;

/** The one optional group: all four variables are missing, or all are set. A part of them is a mistake. */
const isInpostGlobalUnset = (): boolean =>
  Object.values(readEnv(Object.keys(inpostGlobalSchema.shape))).every(
    (value) => !value,
  );

/** Problems of every group, one line per group. Empty when all variables are set. */
export function validateAllEnv(): string[] {
  const problems: string[] = [];
  for (const group of [
    core,
    p24,
    allegro,
    qstash,
    resend,
    inpost,
    ...(isInpostGlobalUnset() ? [] : [inpostGlobal]),
    gmc,
    ai,
    cutout,
  ]) {
    const result = group.check();
    if (!result.ok) {
      problems.push(`${group.name}: ${result.variables.join(", ")}`);
    }
  }
  return problems;
}

// A dev stack without every sandbox key keeps working, so these four read their
// variables without requiring the rest of the group.
export function getAl1Credentials(): {
  clientId: string;
  clientSecret: string;
} | null {
  const { AL1_CLIENT_ID, AL1_CLIENT_SECRET } = readEnv([
    "AL1_CLIENT_ID",
    "AL1_CLIENT_SECRET",
  ]);
  return AL1_CLIENT_ID && AL1_CLIENT_SECRET
    ? { clientId: AL1_CLIENT_ID, clientSecret: AL1_CLIENT_SECRET }
    : null;
}

export function hasQstashSigningKeys(): boolean {
  const keys = readEnv([
    "QSTASH_CURRENT_SIGNING_KEY",
    "QSTASH_NEXT_SIGNING_KEY",
  ]);
  return Boolean(
    keys.QSTASH_CURRENT_SIGNING_KEY && keys.QSTASH_NEXT_SIGNING_KEY,
  );
}

export function getInpostGeowidgetToken(): string | undefined {
  return readEnv(["INPOST_GEOWIDGET"]).INPOST_GEOWIDGET;
}

/** Undefined only outside production: photos then stay raw and the cutout service is not called. */
export function getCutoutServiceUrl(): string | undefined {
  return readEnv(["CUTOUT_SERVICE_URL"]).CUTOUT_SERVICE_URL;
}

// B26: with an emulator host set, the Admin SDK talks to the emulator and accepts
// unsigned tokens. That is only allowed for a demo-* project, never in production.
export function assertEmulatorsOnlyWithDemoProject(
  env: Record<string, string | undefined> = process.env,
): void {
  const emulatorHosts = Object.keys(env).filter(
    (name) => name.endsWith("_EMULATOR_HOST") && env[name],
  );
  if (emulatorHosts.length === 0) return;
  if (env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")) return;
  throw new Error(
    `Refusing to start: ${emulatorHosts.join(", ")} set, but NEXT_PUBLIC_FIREBASE_PROJECT_ID is not a demo-* project`,
  );
}
