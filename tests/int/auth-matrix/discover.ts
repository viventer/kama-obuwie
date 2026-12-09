import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(import.meta.dirname, "../../..");

/** Vite podmienia `import.meta.glob` w miejscu wywołania. Natywny import(file URL) omija aliasy `@/` i `server-only`. */
declare global {
  interface ImportMeta {
    glob(pattern: string[]): Record<string, () => Promise<Record<string, unknown>>>;
  }
}
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

const DIRECTIVE = /^\s*['"]use server['"]\s*;?\s*$/;

export interface ActionRef {
  /** `server-actions/orders/orders.ts#createOrder` */
  id: string;
  fn: (...args: unknown[]) => unknown;
}

export interface RouteRef {
  /** `DELETE /api/orders/[id]` */
  id: string;
  method: HttpMethod;
  /** Ścieżka z nawiasami, np. `/api/orders/[id]`. */
  pattern: string;
  handler: (...args: unknown[]) => unknown;
}

function walk(dir: string, predicate: (file: string) => boolean, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      walk(path, predicate, acc);
    } else if (predicate(path)) acc.push(path);
  }
  return acc;
}

function sourceLines(file: string): string[] {
  return readFileSync(file, "utf8").split("\n");
}

/** Pierwsza linia kodu (po pominięciu komentarzy i pustych linii). */
function firstCodeLine(lines: string[]): string | undefined {
  let inBlock = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (inBlock) {
      if (trimmed.includes("*/")) inBlock = false;
      continue;
    }
    if (trimmed.startsWith("/*")) {
      if (!trimmed.includes("*/")) inBlock = true;
      continue;
    }
    if (trimmed === "" || trimmed.startsWith("//")) continue;
    return line;
  }
  return undefined;
}

export function isUseServerModule(file: string): boolean {
  const first = firstCodeLine(sourceLines(file));
  return first !== undefined && DIRECTIVE.test(first);
}

/** Dyrektywa `use server` niebędąca pierwszą instrukcją pliku (nie da się jej zebrać importem). */
export function inlineUseServerHits(): string[] {
  const roots = [join(ROOT, "server-actions"), join(ROOT, "app")];
  const files = roots.flatMap((root) => walk(root, (file) => file.endsWith(".ts") || file.endsWith(".tsx")));
  const hits: string[] = [];
  for (const file of files) {
    const lines = sourceLines(file);
    let inBlock = false;
    let seenCode = false;
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (inBlock) {
        if (trimmed.includes("*/")) inBlock = false;
        return;
      }
      if (trimmed.startsWith("/*")) {
        if (!trimmed.includes("*/")) inBlock = true;
        return;
      }
      if (trimmed === "" || trimmed.startsWith("//")) return;
      if (DIRECTIVE.test(line)) {
        if (seenCode) hits.push(`${relative(ROOT, file)}:${index + 1}`);
        seenCode = true;
        return;
      }
      seenCode = true;
    });
  }
  return hits;
}

function absFromGlobKey(key: string): string {
  return fileURLToPath(new URL(key, import.meta.url));
}

export async function discoverActions(): Promise<ActionRef[]> {
  const loaders = import.meta.glob([
    "../../../server-actions/**/*.ts",
    "../../../app/**/*.ts",
    "../../../app/**/*.tsx",
  ]);
  const actions: ActionRef[] = [];
  for (const [key, load] of Object.entries(loaders)) {
    const file = absFromGlobKey(key);
    if (!isUseServerModule(file)) continue;
    const mod = await load();
    const idBase = relative(ROOT, file).split(sep).join("/");
    for (const [name, value] of Object.entries(mod)) {
      if (typeof value === "function") actions.push({ id: `${idBase}#${name}`, fn: value as ActionRef["fn"] });
    }
  }
  actions.sort((a, b) => a.id.localeCompare(b.id));
  return actions;
}

/** `/api/(products)/products/[id]/route.ts` → `/api/products/[id]`. */
export function routePattern(file: string): string {
  const rel = relative(join(ROOT, "app/api"), file).replace(/[/\\]route\.ts$/, "");
  const segments = rel.split(sep).filter((segment) => segment.length > 0 && !segment.startsWith("("));
  return `/api/${segments.join("/")}`;
}

export async function discoverRoutes(): Promise<RouteRef[]> {
  const loaders = import.meta.glob(["../../../app/api/**/route.ts"]);
  const routes: RouteRef[] = [];
  for (const [key, load] of Object.entries(loaders)) {
    const file = absFromGlobKey(key);
    const mod = await load();
    const pattern = routePattern(file);
    for (const method of HTTP_METHODS) {
      const handler = mod[method];
      if (typeof handler === "function") {
        routes.push({ id: `${method} ${pattern}`, method, pattern, handler: handler as RouteRef["handler"] });
      }
    }
  }
  routes.sort((a, b) => a.id.localeCompare(b.id));
  return routes;
}
