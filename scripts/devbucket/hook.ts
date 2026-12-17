/**
 * DevBucket hooks of the kama-obuwie dev stack (devbucket.json), run by hook.sh on Node 22.
 *
 *   beforeUp        a worktree gets its own Firestore database e2e-<stackId> with indexes;
 *                   the main checkout uses the shared (default) one. Allows the address in
 *                   Firebase Auth when it is a *-dev.kama-obuwie.pl host.
 *   addressChanged  replaces the allowed address in Firebase Auth.
 *   destroy         deletes only the database this stack created and its allowed address.
 *
 * Input is DevBucket's JSON on stdin, output goes to the file in DEVBUCKET_HOOK_OUTPUT.
 * Keys come from the source file (.env.dev of the main checkout), because destroy may
 * run without the worktree. Every step is safe to repeat.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { z } from "zod";

const STACK_ID = /^dvb-kama-obuwie-[a-z0-9]+$/;
const DATABASE_ID = /^e2e-[a-z0-9-]+$/;
const DEV_HOST = /^[a-z0-9-]+-dev\.kama-obuwie\.pl$/;
const FIREBASE_KEYS = [
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "FIREBASE_CLIENT_EMAIL",
  "FIREBASE_PRIVATE_KEY",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
] as const;

const inputSchema = z.object({
  event: z.enum(["beforeUp", "addressChanged", "destroy"]),
  stackId: z.string().regex(STACK_ID),
  url: z.string().nullable(),
  previousUrl: z.string().nullable(),
  paths: z.object({
    worktree: z.string(),
    mainCheckout: z.string(),
    source: z.string().nullable(),
  }),
  data: z.object({
    databaseId: z.string().optional(),
    authorizedHost: z.string().nullable().optional(),
  }),
});
type Input = z.infer<typeof inputSchema>;

type Output = {
  env?: Record<string, Record<string, string>>;
  data?: Record<string, string | null>;
  notes?: string[];
};

class Refusal extends Error {}

function firebaseEnv(input: Input): NodeJS.ProcessEnv {
  if (!input.paths.source)
    throw new Refusal("devbucket.json has no env.source with the dev keys.");
  const source = parseEnv(readFileSync(input.paths.source, "utf8")) as Record<
    string,
    string | undefined
  >;
  // B22: .env.dev may still have the service account under its old name.
  source.FIREBASE_CLIENT_EMAIL ||= source.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL;
  const env: Record<string, string | undefined> = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
  };
  for (const key of FIREBASE_KEYS) env[key] = source[key];
  return env as NodeJS.ProcessEnv;
}

function run(input: Input, script: string, args: string[]): void {
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", `scripts/dev-stack/${script}`, ...args],
    {
      cwd: process.cwd(),
      env: firebaseEnv(input),
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  if (result.status !== 0)
    throw new Refusal(`${script} ${args.join(" ")} failed.`);
}

function hostOf(url: string | null): string | null {
  return url ? new URL(url).hostname : null;
}

function ownDatabaseId(stackId: string): string {
  const id = `e2e-${stackId}`;
  if (!DATABASE_ID.test(id)) throw new Refusal(`Invalid database id ${id}.`);
  return id;
}

function beforeUp(input: Input): Output {
  const notes: string[] = [];
  const data: Record<string, string | null> = {};
  let databaseId = "";
  if (input.paths.worktree === input.paths.mainCheckout) {
    notes.push("Database: (default), shared with every stack.");
  } else {
    databaseId = ownDatabaseId(input.stackId);
    const started = Date.now();
    run(input, "own-db.ts", ["ensure", databaseId]);
    run(input, "own-db.ts", ["apply-indexes", databaseId]);
    const seconds = Math.round((Date.now() - started) / 1000);
    data.databaseId = databaseId;
    notes.push(`Database: ${databaseId} (own), ready in ${seconds} s.`);
  }
  const host = hostOf(input.url);
  if (host && DEV_HOST.test(host)) {
    run(input, "authorized-domains.ts", ["add", host]);
    data.authorizedHost = host;
  } else {
    notes.push(
      `Google sign-in is not allowed on ${host ?? "this address"}: only *-dev.kama-obuwie.pl hosts are added to Firebase Auth.`,
    );
  }
  return {
    env: { ".env.local": { FIRESTORE_DATABASE_ID: databaseId } },
    data,
    notes,
  };
}

function addressChanged(input: Input): Output {
  const previous = input.data.authorizedHost ?? null;
  const host = hostOf(input.url);
  const next = host && DEV_HOST.test(host) ? host : null;
  if (next) run(input, "authorized-domains.ts", ["add", next]);
  if (previous && previous !== next)
    run(input, "authorized-domains.ts", ["remove", previous]);
  return { data: { authorizedHost: next } };
}

function destroy(input: Input): Output {
  const notes: string[] = [];
  const databaseId = input.data.databaseId;
  if (databaseId) {
    // Only the database this stack created: never (default) or another stack's e2e-*.
    if (databaseId !== ownDatabaseId(input.stackId))
      throw new Refusal(
        `Refusing to delete ${databaseId}: this stack created ${ownDatabaseId(input.stackId)}.`,
      );
    run(input, "own-db.ts", ["delete", databaseId]);
    notes.push(`Deleted database ${databaseId}.`);
  }
  const host = input.data.authorizedHost;
  if (host && DEV_HOST.test(host))
    run(input, "authorized-domains.ts", ["remove", host]);
  return { notes };
}

function main(): void {
  const input = inputSchema.parse(JSON.parse(readFileSync(0, "utf8")));
  const event = process.argv[2];
  if (event !== input.event)
    throw new Refusal(`Called as ${event}, but the input is ${input.event}.`);
  const handlers = { beforeUp, addressChanged, destroy };
  const output = handlers[input.event](input);
  const file = process.env.DEVBUCKET_HOOK_OUTPUT;
  if (file) writeFileSync(file, JSON.stringify(output));
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Hook failed.");
  process.exit(1);
}
