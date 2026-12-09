import { AsyncLocalStorage } from "node:async_hooks";

export type RevalidationRecord =
  | { kind: "path"; path: string; type?: "layout" | "page" }
  | { kind: "tag"; tag: string };

export interface RequestContext {
  /** Ciasteczka wejściowe żądania (nazwa -> wartość). `cookies().set()` zapisuje tu i w `setCookies`. */
  cookies: Map<string, string>;
  headers: Headers;
  /** Ciasteczka ustawione przez kod aplikacji w trakcie żądania. */
  setCookies: Map<string, { value: string; options?: Record<string, unknown> }>;
  revalidations: RevalidationRecord[];
}

const storage = new AsyncLocalStorage<RequestContext>();

export interface RequestInit {
  cookies?: Record<string, string>;
  headers?: HeadersInit;
}

/** Tworzy kontekst żądania (bez uruchamiania kodu); przydatne, gdy test chce zajrzeć do wyniku po wykonaniu. */
export function createRequestContext(init: RequestInit = {}): RequestContext {
  return {
    cookies: new Map(Object.entries(init.cookies ?? {})),
    headers: new Headers(init.headers),
    setCookies: new Map(),
    revalidations: [],
  };
}

/** Wykonuje `fn` wewnątrz kontekstu żądania. Poza nim `cookies()`/`headers()`/`revalidate*` rzucają, jak Next. */
export function withRequest<T>(
  contextOrInit: RequestContext | RequestInit,
  fn: () => T,
): T {
  const ctx =
    "revalidations" in contextOrInit
      ? contextOrInit
      : createRequestContext(contextOrInit);
  return storage.run(ctx, fn);
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

export function requireRequestContext(api: string): RequestContext {
  const ctx = storage.getStore();
  if (!ctx) {
    throw new Error(
      `${api} wywołane poza kontekstem żądania (Next rzuciłby tu to samo). Owiń kod w withRequest().`,
    );
  }
  return ctx;
}

/** Rejestr unieważnień cache zapisanych w bieżącym kontekście. */
export function getRevalidations(): readonly RevalidationRecord[] {
  return requireRequestContext("getRevalidations()").revalidations;
}
