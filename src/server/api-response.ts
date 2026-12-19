import { NextResponse } from "next/server";
import { AppError, type ErrorCode, logError } from "./errors";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  INVALID: 400,
  NOT_FOUND: 400,
  CONFLICT: 409,
  LIMIT: 429,
  EXTERNAL: 503,
};

/**
 * The response of a route that failed. An AppError keeps its message and takes its status from its code. Any other error
 * is logged and answered with `fallback`, so no internal detail reaches the client. Every error body is `{ message }`.
 */
export function toErrorResponse(
  error: unknown,
  operation: string,
  fallback: string,
  fallbackStatus = 500,
): Response {
  if (error instanceof AppError) {
    return NextResponse.json(
      { message: error.message },
      { status: STATUS[error.code] },
    );
  }
  logError(operation, error);
  return NextResponse.json({ message: fallback }, { status: fallbackStatus });
}
