/**
 * Named Firestore databases for E2E in the dev project only.
 *
 *   node --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts export-indexes
 *   node --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts ensure <id>
 *   node --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts apply-indexes <id>
 *   node --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts wipe <id>
 *   node --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts delete <id>
 *   node --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts list
 *
 * ensure refuses a project outside DEV_FIREBASE_PROJECT_IDS and a name that
 * does not match ^e2e-. (default) is only read (location, index metadata).
 * delete also removes the stage Auth users and the e2e/<slug>/ Storage prefix.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { z } from "zod";
import { DEV_FIREBASE_PROJECT_IDS } from "../../src/lib/devStackGuard";

const DATABASE_ID = /^e2e-[a-z0-9-]+$/;
const INDEXES_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../firestore.indexes.json",
);
const READY_TIMEOUT_MS = 30 * 60 * 1000;
const IAM_PERMISSIONS = [
  "datastore.databases.create",
  "datastore.databases.delete",
  "datastore.databases.get",
  "datastore.databases.getMetadata",
  "datastore.databases.list",
  "datastore.databases.update",
  "datastore.indexes.create",
  "datastore.indexes.delete",
  "datastore.indexes.get",
  "datastore.indexes.list",
  "datastore.indexes.update",
] as const;

const envSchema = z.object({
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.string().min(1),
  FIREBASE_PRIVATE_KEY: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: z.string().min(1).optional(),
});

const orderSchema = z.enum(["ASCENDING", "DESCENDING"]);
const scopeSchema = z.enum(["COLLECTION", "COLLECTION_GROUP"]);
const vectorSchema = z.object({
  dimension: z.number(),
  flat: z.object({}).optional(),
});
const fileFieldSchema = z.object({
  fieldPath: z.string().min(1),
  order: orderSchema.optional(),
  arrayConfig: z.literal("CONTAINS").optional(),
  vectorConfig: vectorSchema.optional(),
});
const fileIndexSchema = z.object({
  collectionGroup: z.string().min(1),
  queryScope: scopeSchema,
  fields: z.array(fileFieldSchema).min(1),
  density: z.string().optional(),
  apiScope: z.string().optional(),
  multikey: z.boolean().optional(),
});
const fieldOverrideSchema = z.object({
  collectionGroup: z.string().min(1),
  fieldPath: z.string().min(1),
  ttl: z.boolean().optional(),
  indexes: z.array(
    z.object({
      queryScope: scopeSchema,
      order: orderSchema.optional(),
      arrayConfig: z.literal("CONTAINS").optional(),
      vectorConfig: vectorSchema.optional(),
    }),
  ),
});
const indexesFileSchema = z.object({
  indexes: z.array(fileIndexSchema),
  fieldOverrides: z.array(fieldOverrideSchema),
});

type Env = z.infer<typeof envSchema>;
type FileField = z.infer<typeof fileFieldSchema>;
type FileIndex = z.infer<typeof fileIndexSchema>;
type FieldOverride = z.infer<typeof fieldOverrideSchema>;
type IndexesFile = z.infer<typeof indexesFileSchema>;

type Database = {
  name?: string;
  locationId?: string;
  type?: string;
  databaseEdition?: string;
};
type ApiIndex = {
  name?: string;
  queryScope?: "COLLECTION" | "COLLECTION_GROUP";
  fields?: FileField[];
  state?: string;
  density?: string;
  apiScope?: string;
  multikey?: boolean;
};
type ApiField = {
  name?: string;
  indexConfig?: { indexes?: ApiIndex[]; usesAncestorConfig?: boolean };
  ttlConfig?: unknown;
};
type Operation = {
  name?: string;
  done?: boolean;
  error?: { code?: number; message?: string };
};

class StopError extends Error {}

function redact(text: string): string {
  return text
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/private_key[\s\S]{0,40}/gi, "private_key [redacted]")
    .slice(0, 800);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function errorMessage(body: unknown): string {
  const error = asRecord(asRecord(body).error);
  const message = typeof error.message === "string" ? error.message : "";
  return redact(message || "unknown error");
}

function permissionFrom(
  body: unknown,
): { permission: string; resource: string } | null {
  const details = asRecord(asRecord(body).error).details;
  if (!Array.isArray(details)) return null;
  for (const detail of details) {
    const metadata = asRecord(asRecord(detail).metadata);
    if (typeof metadata.permission === "string") {
      return {
        permission: metadata.permission,
        resource:
          typeof metadata.resource === "string"
            ? metadata.resource
            : "(unknown resource)",
      };
    }
  }
  return null;
}

function stopForPermission(body: unknown, fallback: string): never {
  const found = permissionFrom(body);
  const permission = found?.permission ?? "(unknown)";
  const resource = found?.resource ?? "(unknown resource)";
  throw new StopError(
    `STOP: missing permission ${permission} on ${resource}. ${errorMessage(body) || fallback} The (default) database was not changed. No roles were granted.`,
  );
}

function assertProject(projectId: string): void {
  if (!DEV_FIREBASE_PROJECT_IDS.includes(projectId)) {
    throw new StopError(
      `Refused: ${projectId} is not a Firebase dev project. The (default) database was not changed.`,
    );
  }
}

function assertDatabaseId(databaseId: string): void {
  if (databaseId === "(default)" || !DATABASE_ID.test(databaseId)) {
    throw new StopError(
      `Refused: the database name must match ^e2e- (got ${databaseId}). The (default) database was not changed.`,
    );
  }
}

function loadEnv(): Env {
  const env = envSchema.parse({
    ...process.env,
    // B22: the old name still works until the env files are renamed.
    FIREBASE_CLIENT_EMAIL:
      process.env.FIREBASE_CLIENT_EMAIL ||
      process.env.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL,
  });
  assertProject(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  return env;
}

async function accessToken(env: Env): Promise<string> {
  const credential = cert({
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  });
  const token = await credential.getAccessToken();
  if (!token.access_token)
    throw new StopError("The service account returned no access token.");
  return token.access_token;
}

async function api(
  token: string,
  url: string,
  init?: RequestInit,
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!text) return { status: response.status, body: null };
  try {
    return { status: response.status, body: JSON.parse(text) as unknown };
  } catch {
    return {
      status: response.status,
      body: { error: { message: redact(text) } },
    };
  }
}

function databaseResource(projectId: string, databaseId: string): string {
  return `projects/${projectId}/databases/${encodeURIComponent(databaseId)}`;
}

async function listPages<T>(
  token: string,
  url: string,
  field: string,
): Promise<T[]> {
  const items: T[] = [];
  let pageToken = "";
  for (;;) {
    const parsed = new URL(url);
    if (pageToken) parsed.searchParams.set("pageToken", pageToken);
    const { status, body } = await api(token, parsed.toString());
    if (status === 401 || status === 403)
      stopForPermission(body, `read ${parsed.pathname}`);
    if (status !== 200)
      throw new StopError(`Read failed (${status}): ${errorMessage(body)}`);
    const record = asRecord(body);
    const page = record[field];
    if (Array.isArray(page)) items.push(...(page as T[]));
    const next = record.nextPageToken;
    if (typeof next !== "string" || next === "") return items;
    pageToken = next;
  }
}

async function testIamPermissions(
  token: string,
  projectId: string,
): Promise<string[] | "unavailable"> {
  const { status, body } = await api(
    token,
    `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}:testIamPermissions`,
    {
      method: "POST",
      body: JSON.stringify({ permissions: [...IAM_PERMISSIONS] }),
    },
  );
  if (status === 401 || status === 403) return "unavailable";
  if (status !== 200) {
    console.log(
      `testIamPermissions unavailable (${status}): ${errorMessage(body)}`,
    );
    return "unavailable";
  }
  const permissions = asRecord(body).permissions;
  return Array.isArray(permissions)
    ? permissions.filter((item): item is string => typeof item === "string")
    : [];
}

type GetDatabase =
  | { kind: "ok"; database: Database }
  | { kind: "missing" }
  | { kind: "denied"; body: unknown };

async function getDatabase(
  token: string,
  projectId: string,
  databaseId: string,
): Promise<GetDatabase> {
  const { status, body } = await api(
    token,
    `https://firestore.googleapis.com/v1/${databaseResource(projectId, databaseId)}`,
  );
  if (status === 404) return { kind: "missing" };
  if (status === 401 || status === 403) return { kind: "denied", body };
  if (status !== 200)
    throw new StopError(
      `Reading database ${databaseId} failed (${status}): ${errorMessage(body)}`,
    );
  return { kind: "ok", database: body as Database };
}

async function readDefaultLocation(
  token: string,
  projectId: string,
): Promise<Database> {
  const direct = await getDatabase(token, projectId, "(default)");
  if (
    direct.kind === "ok" &&
    direct.database.locationId &&
    direct.database.type === "FIRESTORE_NATIVE"
  ) {
    return direct.database;
  }
  if (direct.kind === "denied") {
    const found = permissionFrom(direct.body);
    console.log(
      `Read of (default) denied (${found?.permission ?? "no permission"} on ${found?.resource ?? "projects/" + projectId + "/databases/(default)"}). Listing databases, metadata only.`,
    );
  }
  const databases = await listPages<Database>(
    token,
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases`,
    "databases",
  );
  const database = databases.find((item) =>
    item.name?.endsWith("/databases/(default)"),
  );
  if (!database?.locationId || database.type !== "FIRESTORE_NATIVE") {
    throw new StopError(
      "STOP: could not read the location of the (default) database. Missing permission: datastore.databases.get on projects/" +
        projectId +
        "/databases/(default). The (default) database was not changed. No roles were granted.",
    );
  }
  return database;
}

async function waitOperation(token: string, name: string): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { status, body } = await api(
      token,
      `https://firestore.googleapis.com/v1/${name}`,
    );
    if (status === 401 || status === 403)
      stopForPermission(body, `operation ${name}`);
    if (status !== 200)
      throw new StopError(
        `Reading the operation failed (${status}): ${errorMessage(body)}`,
      );
    const operation = body as Operation;
    if (operation.done) {
      if (operation.error && operation.error.code !== 6) {
        throw new StopError(
          `Firestore operation failed: ${redact(operation.error.message ?? "unknown error")}`,
        );
      }
      return;
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 3000));
  }
  throw new StopError("Timed out waiting for the Firestore operation.");
}

async function ensure(
  env: Env,
  token: string,
  databaseId: string,
): Promise<void> {
  assertDatabaseId(databaseId);
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const granted = await testIamPermissions(token, projectId);
  if (granted === "unavailable") {
    console.log(
      "testIamPermissions is unavailable on the project. IAM conditions still require a real attempt to create the database.",
    );
  } else {
    console.log(
      `testIamPermissions (without IAM conditions): ${granted.length ? granted.join(", ") : "(none of the requested)"}`,
    );
    if (!granted.includes("datastore.databases.create")) {
      console.log(
        "datastore.databases.create is not granted unconditionally. Trying to create an e2e- database (condition on resource.name).",
      );
    }
  }

  const existing = await getDatabase(token, projectId, databaseId);
  if (existing.kind === "ok") {
    console.log(
      `Database ${databaseId} already exists (${existing.database.locationId ?? "?"}, ${existing.database.type ?? "?"}).`,
    );
    return;
  }
  if (existing.kind === "denied") {
    const found = permissionFrom(existing.body);
    console.log(
      `Read of ${databaseId} denied (${found?.permission ?? "unknown permission"}). Trying to create it, no changes to (default).`,
    );
  }

  const source = await readDefaultLocation(token, projectId);
  const createBody: Record<string, string> = {
    type: "FIRESTORE_NATIVE",
    locationId: source.locationId ?? "",
  };
  if (
    source.databaseEdition &&
    source.databaseEdition !== "DATABASE_EDITION_UNSPECIFIED"
  ) {
    createBody.databaseEdition = source.databaseEdition;
  }
  const { status, body } = await api(
    token,
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases?databaseId=${encodeURIComponent(databaseId)}`,
    { method: "POST", body: JSON.stringify(createBody) },
  );
  if (status === 409) {
    console.log(`Database ${databaseId} already exists.`);
    return;
  }
  if (status !== 200 && status !== 201) {
    if (status === 401 || status === 403)
      stopForPermission(body, "database creation");
    throw new StopError(
      `Creating database ${databaseId} failed (${status}): ${errorMessage(body)} The (default) database was not changed.`,
    );
  }
  const name = (body as Operation).name;
  if (!name)
    throw new StopError(
      "Database creation returned no operation. The (default) database was not changed.",
    );
  await waitOperation(token, name);
  console.log(
    `Created ${databaseId} (FIRESTORE_NATIVE, ${source.locationId}). The (default) database was not changed.`,
  );
}

function tail(name: string | undefined, marker: string): string {
  const value = name ?? "";
  const index = value.lastIndexOf(marker);
  return index === -1
    ? ""
    : decodeURIComponent(value.slice(index + marker.length));
}

function definedField(field: FileField): FileField {
  const next: FileField = { fieldPath: field.fieldPath };
  if (field.order) next.order = field.order;
  if (field.arrayConfig) next.arrayConfig = field.arrayConfig;
  if (field.vectorConfig)
    next.vectorConfig = {
      dimension: field.vectorConfig.dimension,
      flat: field.vectorConfig.flat,
    };
  return next;
}

function userFields(fields: FileField[] | undefined): FileField[] {
  return (fields ?? [])
    .filter((field) => field.fieldPath !== "__name__")
    .map(definedField);
}

function indexKey(index: {
  collectionGroup: string;
  queryScope?: string;
  fields: FileField[];
  density?: string;
  apiScope?: string;
}): string {
  const fields = index.fields
    .map(
      (field) =>
        `${field.fieldPath}:${field.order ?? ""}:${field.arrayConfig ?? ""}:${field.vectorConfig?.dimension ?? ""}`,
    )
    .join(",");
  return [
    index.collectionGroup,
    index.queryScope ?? "",
    index.apiScope ?? "",
    index.density ?? "",
    fields,
  ].join("|");
}

function toFileIndex(apiIndex: ApiIndex): FileIndex | null {
  const fields = userFields(apiIndex.fields);
  const collectionGroup = tail(apiIndex.name, "/collectionGroups/").split(
    "/indexes/",
  )[0];
  if (
    !collectionGroup ||
    fields.length === 0 ||
    (apiIndex.queryScope !== "COLLECTION" &&
      apiIndex.queryScope !== "COLLECTION_GROUP")
  ) {
    return null;
  }
  const fileIndex: FileIndex = {
    collectionGroup,
    queryScope: apiIndex.queryScope,
    fields,
  };
  if (
    apiIndex.density &&
    apiIndex.density !== "DENSITY_UNSPECIFIED" &&
    apiIndex.density !== "SPARSE_ALL"
  )
    fileIndex.density = apiIndex.density;
  if (apiIndex.apiScope && apiIndex.apiScope !== "ANY_API")
    fileIndex.apiScope = apiIndex.apiScope;
  if (apiIndex.multikey) fileIndex.multikey = true;
  return fileIndex;
}

function toFieldOverride(field: ApiField): FieldOverride | null {
  if (field.indexConfig?.usesAncestorConfig !== false) return null;
  const name = field.name ?? "";
  const collectionGroup = tail(name, "/collectionGroups/").split("/fields/")[0];
  const fieldPath = tail(name, "/fields/");
  if (!collectionGroup || !fieldPath) return null;
  const indexes = (field.indexConfig.indexes ?? []).flatMap((index) => {
    const queryScope = index.queryScope;
    if (queryScope !== "COLLECTION" && queryScope !== "COLLECTION_GROUP")
      return [];
    const own =
      userFields(index.fields).find((item) => item.fieldPath === fieldPath) ??
      userFields(index.fields)[0];
    if (!own) return [];
    return [
      {
        queryScope,
        ...(own.order ? { order: own.order } : {}),
        ...(own.arrayConfig ? { arrayConfig: own.arrayConfig } : {}),
        ...(own.vectorConfig ? { vectorConfig: own.vectorConfig } : {}),
      },
    ];
  });
  return {
    collectionGroup,
    fieldPath,
    ttl: field.ttlConfig !== undefined,
    indexes,
  };
}

async function exportIndexes(env: Env, token: string): Promise<void> {
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const base = `https://firestore.googleapis.com/v1/${databaseResource(projectId, "(default)")}/collectionGroups/-`;
  const apiIndexes = await listPages<ApiIndex>(
    token,
    `${base}/indexes`,
    "indexes",
  );
  const fields = await listPages<ApiField>(
    token,
    `${base}/fields?filter=${encodeURIComponent("indexConfig.usesAncestorConfig=false")}`,
    "fields",
  );
  const indexes = apiIndexes
    .map(toFileIndex)
    .filter((index): index is FileIndex => index !== null)
    .sort((a, b) => indexKey(a).localeCompare(indexKey(b)));
  const fieldOverrides = fields
    .map(toFieldOverride)
    .filter((field): field is FieldOverride => field !== null)
    .sort((a, b) =>
      `${a.collectionGroup}/${a.fieldPath}`.localeCompare(
        `${b.collectionGroup}/${b.fieldPath}`,
      ),
    );
  const file: IndexesFile = { indexes, fieldOverrides };
  writeFileSync(INDEXES_PATH, `${JSON.stringify(file, null, 2)}\n`);
  console.log(
    `Wrote ${indexes.length} indexes and ${fieldOverrides.length} fieldOverrides to firestore.indexes.json. The (default) database was not changed.`,
  );
}

function desiredComposite(index: FileIndex): Record<string, unknown> {
  const body: Record<string, unknown> = {
    queryScope: index.queryScope,
    fields: userFields(index.fields),
  };
  if (index.density) body.density = index.density;
  if (index.apiScope) body.apiScope = index.apiScope;
  if (index.multikey) body.multikey = true;
  return body;
}

async function createComposite(
  token: string,
  projectId: string,
  databaseId: string,
  index: FileIndex,
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/${databaseResource(projectId, databaseId)}/collectionGroups/${encodeURIComponent(index.collectionGroup)}/indexes`;
  const { status, body } = await api(token, url, {
    method: "POST",
    body: JSON.stringify(desiredComposite(index)),
  });
  if (status === 409) return;
  if (status === 401 || status === 403)
    stopForPermission(body, `index creation ${index.collectionGroup}`);
  if (status !== 200 && status !== 201)
    throw new StopError(
      `Index ${index.collectionGroup} (${status}): ${errorMessage(body)}`,
    );
  const name = (body as Operation).name;
  if (name) console.log(`index accepted: ${index.collectionGroup}`);
}

async function applyFieldOverride(
  token: string,
  projectId: string,
  databaseId: string,
  field: FieldOverride,
): Promise<void> {
  const url =
    `https://firestore.googleapis.com/v1/${databaseResource(projectId, databaseId)}` +
    `/collectionGroups/${encodeURIComponent(field.collectionGroup)}/fields/${encodeURIComponent(field.fieldPath)}` +
    `?updateMask=${field.ttl ? "indexConfig,ttlConfig" : "indexConfig"}`;
  const indexConfig = {
    indexes: field.indexes.map((index) => ({
      queryScope: index.queryScope,
      fields: [
        definedField({
          fieldPath: field.fieldPath,
          order: index.order,
          arrayConfig: index.arrayConfig,
          vectorConfig: index.vectorConfig,
        }),
      ],
    })),
  };
  const payload: Record<string, unknown> = { indexConfig };
  if (field.ttl) payload.ttlConfig = {};
  const { status, body } = await api(token, url, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (status === 401 || status === 403)
    stopForPermission(
      body,
      `fieldOverride ${field.collectionGroup}.${field.fieldPath}`,
    );
  if (status !== 200) {
    throw new StopError(
      `fieldOverride ${field.collectionGroup}.${field.fieldPath} (${status}): ${errorMessage(body)}`,
    );
  }
}

function compositeReady(existing: ApiIndex[], wanted: FileIndex[]): string[] {
  const ready = new Set(
    existing
      .filter((index) => index.state === "READY")
      .map(toFileIndex)
      .filter((index): index is FileIndex => index !== null)
      .map((index) => indexKey(index)),
  );
  return wanted
    .filter((index) => !ready.has(indexKey(index)))
    .map((index) => index.collectionGroup);
}

function overrideKey(
  field: FieldOverride,
  index: FieldOverride["indexes"][number],
): string {
  return `${field.collectionGroup}|${field.fieldPath}|${index.queryScope}|${index.order ?? ""}|${index.arrayConfig ?? ""}|${index.vectorConfig?.dimension ?? ""}`;
}

function pendingOverrides(
  fields: ApiField[],
  wanted: FieldOverride[],
): string[] {
  const ready = new Set<string>();
  for (const field of fields) {
    const override = toFieldOverride(field);
    if (!override) continue;
    for (const index of field.indexConfig?.indexes ?? []) {
      if (
        index.state !== "READY" ||
        (index.queryScope !== "COLLECTION" &&
          index.queryScope !== "COLLECTION_GROUP")
      )
        continue;
      const own = userFields(index.fields).find(
        (item) => item.fieldPath === override.fieldPath,
      );
      if (!own) continue;
      ready.add(
        overrideKey(override, {
          queryScope: index.queryScope,
          order: own.order,
          arrayConfig: own.arrayConfig,
          vectorConfig: own.vectorConfig,
        }),
      );
    }
  }
  return wanted.flatMap((field) =>
    field.indexes
      .filter((index) => !ready.has(overrideKey(field, index)))
      .map(
        (index) =>
          `${field.collectionGroup}.${field.fieldPath}:${index.queryScope}`,
      ),
  );
}

async function waitForIndexes(
  token: string,
  projectId: string,
  databaseId: string,
  file: IndexesFile,
): Promise<void> {
  const root = `https://firestore.googleapis.com/v1/${databaseResource(projectId, databaseId)}/collectionGroups/-`;
  const deadline = Date.now() + READY_TIMEOUT_MS;
  for (;;) {
    const existing = await listPages<ApiIndex>(
      token,
      `${root}/indexes`,
      "indexes",
    );
    const broken = existing
      .filter((index) => index.state === "NEEDS_REPAIR")
      .map((index) => tail(index.name, "/collectionGroups/"));
    if (broken.length > 0)
      throw new StopError(`Index needs repair: ${broken.join(", ")}`);
    const pending = compositeReady(existing, file.indexes);
    const fields =
      file.fieldOverrides.length === 0
        ? []
        : await listPages<ApiField>(
            token,
            `${root}/fields?filter=${encodeURIComponent("indexConfig.usesAncestorConfig=false")}`,
            "fields",
          );
    const pendingFields = pendingOverrides(fields, file.fieldOverrides);
    if (pending.length === 0 && pendingFields.length === 0) {
      console.log(
        `Indexes ${databaseId}: READY (${file.indexes.length} composite, ${file.fieldOverrides.length} fieldOverrides).`,
      );
      return;
    }
    if (Date.now() > deadline) {
      throw new StopError(
        `Indexes did not reach READY: ${[...pending, ...pendingFields].slice(0, 8).join(", ")}`,
      );
    }
    console.log(
      `Indexes ${databaseId}: waiting, composite ${pending.length}, fieldOverrides ${pendingFields.length}.`,
    );
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 10000));
  }
}

async function applyIndexes(
  env: Env,
  token: string,
  databaseId: string,
): Promise<void> {
  assertDatabaseId(databaseId);
  const file = indexesFileSchema.parse(
    JSON.parse(readFileSync(INDEXES_PATH, "utf8")) as unknown,
  );
  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  for (const index of file.indexes)
    await createComposite(token, projectId, databaseId, index);
  for (const field of file.fieldOverrides)
    await applyFieldOverride(token, projectId, databaseId, field);
  await waitForIndexes(token, projectId, databaseId, file);
}

function adminApp(env: Env) {
  return initializeApp(
    {
      credential: cert({
        projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      }),
      projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      ...(env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
        ? { storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET }
        : {}),
    },
    "own-db",
  );
}

async function wipe(env: Env, databaseId: string): Promise<void> {
  assertDatabaseId(databaseId);
  const db = getFirestore(adminApp(env), databaseId);
  const collections = await db.listCollections();
  for (const collection of collections) {
    console.log(`wipe ${databaseId}/${collection.id}`);
    await db.recursiveDelete(collection);
  }
  console.log(`Wiped ${databaseId} (${collections.length} collections).`);
}

function slugOf(databaseId: string): string {
  const slug = databaseId.slice("e2e-".length);
  if (!slug || slug.includes("/") || slug.includes("..")) {
    throw new StopError(`Refused: invalid database slug ${databaseId}.`);
  }
  return slug;
}

async function deleteDatabase(
  env: Env,
  token: string,
  databaseId: string,
): Promise<void> {
  assertDatabaseId(databaseId);
  const slug = slugOf(databaseId);
  const app = adminApp(env);
  const auth = getAuth(app);
  for (const uid of [`${databaseId}-admin`, `${databaseId}-unverified`]) {
    try {
      await auth.deleteUser(uid);
      console.log(`Deleted Auth user ${uid}.`);
    } catch (error) {
      const code = asRecord(error).code;
      if (code === "auth/user-not-found") {
        console.log(`Auth user ${uid} does not exist.`);
        continue;
      }
      throw error;
    }
  }
  if (!env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) {
    throw new StopError(
      "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET is missing. The database was not deleted.",
    );
  }
  const prefix = `e2e/${slug}/`;
  await getStorage(app).bucket().deleteFiles({ prefix, force: true });
  console.log(`Deleted Storage objects ${prefix}.`);

  const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const { status, body } = await api(
    token,
    `https://firestore.googleapis.com/v1/${databaseResource(projectId, databaseId)}`,
    {
      method: "DELETE",
    },
  );
  if (status === 404) {
    console.log(`Database ${databaseId} no longer exists.`);
    return;
  }
  if (status === 401 || status === 403)
    stopForPermission(body, "database deletion");
  if (status !== 200)
    throw new StopError(
      `Deleting database ${databaseId} failed (${status}): ${errorMessage(body)}`,
    );
  const name = (body as Operation).name;
  if (name) await waitOperation(token, name);
  console.log(
    `Deleted database ${databaseId}. The (default) database was not changed.`,
  );
}

async function listDatabases(env: Env, token: string): Promise<void> {
  const databases = await listPages<Database>(
    token,
    `https://firestore.googleapis.com/v1/projects/${env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}/databases`,
    "databases",
  );
  for (const database of databases) {
    const id = tail(database.name, "/databases/");
    if (DATABASE_ID.test(id)) console.log(id);
  }
}

async function main(): Promise<void> {
  const [command, databaseId] = process.argv.slice(2);
  const env = loadEnv();
  const token = await accessToken(env);
  if (command === "export-indexes") {
    if (databaseId)
      throw new StopError(
        "export-indexes takes no database id: it only reads (default).",
      );
    await exportIndexes(env, token);
    return;
  }
  if (command === "list") {
    if (databaseId) throw new StopError("list takes no database id.");
    return listDatabases(env, token);
  }
  if (!databaseId)
    throw new StopError(
      "Usage: ensure|apply-indexes|wipe|delete <id>, export-indexes or list",
    );
  if (command === "ensure") return ensure(env, token, databaseId);
  if (command === "apply-indexes") return applyIndexes(env, token, databaseId);
  if (command === "wipe") return wipe(env, databaseId);
  if (command === "delete") return deleteDatabase(env, token, databaseId);
  throw new StopError(`Unknown command: ${command ?? "(none)"}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Error";
  console.error(redact(message));
  process.exit(1);
});
