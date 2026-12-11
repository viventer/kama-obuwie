import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContext {
  /** Incoming request cookies (name -> value). `cookies().set()` writes here and to `setCookies`. */
  cookies: Map<string, string>;
  /** Cookies set by app code during the request. */
  setCookies: Map<string, { value: string; options?: Record<string, unknown> }>;
}

const storage = new AsyncLocalStorage<RequestContext>();

export interface RequestInit {
  cookies?: Record<string, string>;
}

export function createRequestContext(init: RequestInit = {}): RequestContext {
  return {
    cookies: new Map(Object.entries(init.cookies ?? {})),
    setCookies: new Map(),
  };
}

/** Runs `fn` inside a request context. Outside one, `cookies()`, `revalidatePath()` and `refresh()` throw, as in Next. */
export function withRequest<T>(
  contextOrInit: RequestContext | RequestInit,
  fn: () => T,
): T {
  const ctx =
    "setCookies" in contextOrInit
      ? contextOrInit
      : createRequestContext(contextOrInit);
  return storage.run(ctx, fn);
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

export function requireRequestContext(api: string): RequestContext {
  const ctx = storage.getStore();
  if (!ctx)
    throw new Error(
      `${api} called outside a request context (Next would throw too). Wrap the code in withRequest().`,
    );
  return ctx;
}
