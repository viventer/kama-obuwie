import { requireRequestContext } from "./request-context";

/** Shim `next/headers` (Next 15: `cookies()` i `headers()` są asynchroniczne). */
export async function cookies() {
  const ctx = requireRequestContext("cookies()");
  const entry = (name: string) => ({ name, value: ctx.cookies.get(name) ?? "" });
  return {
    get: (name: string) => (ctx.cookies.has(name) ? entry(name) : undefined),
    getAll: () => [...ctx.cookies.keys()].map(entry),
    has: (name: string) => ctx.cookies.has(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      ctx.cookies.set(name, value);
      ctx.setCookies.set(name, { value, options });
    },
    delete: (name: string) => {
      ctx.cookies.delete(name);
      ctx.setCookies.set(name, { value: "", options: { maxAge: 0 } });
    },
  };
}

export async function headers(): Promise<Headers> {
  return requireRequestContext("headers()").headers;
}
