export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INVALID"
  | "NOT_FOUND"
  | "CONFLICT"
  | "LIMIT"
  | "EXTERNAL";

/** An expected failure. The message is shown to the user, so it is in Polish and holds no internal details. */
export class AppError extends Error {
  code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}

/**
 * Logs the stack (which holds the message) and never the error object: the error of an SDK or an HTTP client can carry
 * the request, so the access token, and the full response.
 */
export function logError(
  operation: string,
  error: unknown,
  documentId?: string,
): void {
  const code =
    error instanceof Error && "code" in error ? String(error.code) : "INTERNAL";
  console.error(
    [operation, code, documentId].filter(Boolean).join(" "),
    error instanceof Error ? error.stack : typeof error,
  );
}
