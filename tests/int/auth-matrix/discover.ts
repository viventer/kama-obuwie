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
    glob(
      patterns: string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, string>;
  }
}

// Vite needs literal patterns, so the list appears twice: once for the source text, once for the modules.
const SOURCES = import.meta.glob(
  [
    "../../../src/server/**/*.ts",
    "../../../src/integrations/**/*.ts",
    "../../../src/modules/**/*.ts",
    "../../../src/app/**/*.ts",
    "../../../src/app/**/*.tsx",
  ],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);
const MODULES = import.meta.glob([
  "../../../src/server/**/*.ts",
  "../../../src/integrations/**/*.ts",
  "../../../src/modules/**/*.ts",
  "../../../src/app/**/*.ts",
  "../../../src/app/**/*.tsx",
]);
// Keys stay relative to `src/`, so the ids in policy.ts do not depend on where the code lives.
const repoPath = (key: string): string => key.replace(/^(\.\.\/)+(src\/)?/, "");
const DIRECTIVE = /^[ \t]*["']use server["'];?[ \t]*$/gm;
const MODULE_DIRECTIVE =
  /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use server["']/;

/** `"use server"` anywhere but as the first statement of a file cannot be discovered by importing the module. */
export function inlineUseServerHits(): string[] {
  const hits: string[] = [];
  for (const [key, source] of Object.entries(SOURCES)) {
    const first = MODULE_DIRECTIVE.test(source) ? 1 : 0;
    [...source.matchAll(DIRECTIVE)].slice(first).forEach((match) => {
      hits.push(
        `${repoPath(key)}:${source.slice(0, match.index).split("\n").length}`,
      );
    });
  }
  return hits.sort();
}

/** Every function exported from a `"use server"` module. */
export async function discoverActions(): Promise<ActionRef[]> {
  const actions: ActionRef[] = [];
  for (const [key, load] of Object.entries(MODULES)) {
    if (!MODULE_DIRECTIVE.test(SOURCES[key] ?? "")) continue;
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
