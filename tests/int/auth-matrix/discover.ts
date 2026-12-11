import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
const HTTP_METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

export interface ActionRef {
  /** `modules/orders/server/orders.ts#createOrder` */
  id: string;
  fn: (...args: unknown[]) => unknown;
}

export interface RouteRef {
  /** `DELETE /api/orders/[id]` */
  id: string;
  method: HttpMethod;
  handler: (...args: unknown[]) => unknown;
}

// Vite rewrites `import.meta.glob` in place; a native import() of a file URL would bypass the `@/` and `server-only` aliases.
declare global {
  interface ImportMeta {
    glob(
      patterns: string[],
    ): Record<string, () => Promise<Record<string, unknown>>>;
  }
}

// Keys stay relative to `src/`, so the ids in policy.ts do not depend on where the code lives.
const repoPath = (key: string): string => key.replace(/^(\.\.\/)+(src\/)?/, "");
const SRC = fileURLToPath(new URL("../../../src/", import.meta.url));
const SOURCES = new Map(
  readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => [file, readFileSync(join(SRC, file), "utf8")]),
);
const MODULES = import.meta.glob(["../../../src/**/*.{ts,tsx}"]);
const DIRECTIVE = /^[ \t]*["']use server["'];?[ \t]*$/gm;
const MODULE_DIRECTIVE =
  /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use server["']/;

/** `"use server"` anywhere but as the first statement of a file cannot be discovered by importing the module. */
export function inlineUseServerHits(): string[] {
  const hits: string[] = [];
  for (const [file, source] of SOURCES) {
    const first = MODULE_DIRECTIVE.test(source) ? 1 : 0;
    [...source.matchAll(DIRECTIVE)].slice(first).forEach((match) => {
      hits.push(`${file}:${source.slice(0, match.index).split("\n").length}`);
    });
  }
  return hits.sort();
}

/** Every function exported from a `"use server"` module. */
export async function discoverActions(): Promise<ActionRef[]> {
  const actions: ActionRef[] = [];
  for (const [key, load] of Object.entries(MODULES)) {
    if (!MODULE_DIRECTIVE.test(SOURCES.get(repoPath(key)) ?? "")) continue;
    for (const [name, value] of Object.entries(await load())) {
      if (typeof value === "function")
        actions.push({
          id: `${repoPath(key)}#${name}`,
          fn: value as ActionRef["fn"],
        });
    }
  }
  return actions.sort((a, b) => a.id.localeCompare(b.id));
}

/** Every exported HTTP method handler. `app/api/(products)/products/[id]/route.ts` becomes `/api/products/[id]`. */
export async function discoverRoutes(): Promise<RouteRef[]> {
  const routes: RouteRef[] = [];
  for (const [key, load] of Object.entries(
    import.meta.glob(["../../../src/app/api/**/route.ts"]),
  )) {
    const path = repoPath(key)
      .replace(/^app\/|\/route\.ts$/g, "")
      .split("/")
      .filter((segment) => !segment.startsWith("("))
      .join("/");
    const mod = await load();
    for (const method of HTTP_METHODS) {
      const handler = mod[method];
      if (typeof handler === "function")
        routes.push({
          id: `${method} /${path}`,
          method,
          handler: handler as RouteRef["handler"],
        });
    }
  }
  return routes.sort((a, b) => a.id.localeCompare(b.id));
}
