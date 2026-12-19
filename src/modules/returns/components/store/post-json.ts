export type PostResult =
  | { reached: true; status: number; body: unknown }
  /** No connection, or no answer within the time limit. */
  | { reached: false };

const TIMEOUT_MS = 30_000;

/** POST of the customer's form to `src/app/api/returns`. Never throws, so the callers have one path for "no answer". */
export async function postJson(
  url: string,
  body: unknown,
): Promise<PostResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const parsed: unknown = await response.json().catch(() => null);
    return { reached: true, status: response.status, body: parsed };
  } catch {
    return { reached: false };
  }
}

/** The one field of a successful answer, e.g. `orderId` or `returnId`, or null when the body is something else. */
export function readId(body: unknown, field: string): string | null {
  if (typeof body !== "object" || body === null || !(field in body)) {
    return null;
  }
  const value = (body as Record<string, unknown>)[field];
  return typeof value === "string" && value.length > 0 ? value : null;
}
