import "server-only";

import { RetryableError } from "@/server/background-actions/errors";
import { AppError, logError } from "@/server/errors";

/** Logs a failed side effect and returns its reason for a warning. */
export function reportFailure(
  operation: string,
  error: unknown,
  documentId?: string,
): string {
  logError(operation, error, documentId);
  if (error instanceof RetryableError) return error.reason;
  return error instanceof AppError
    ? error.message
    : "wystąpił nieoczekiwany błąd";
}
