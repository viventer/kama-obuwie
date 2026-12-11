import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import {
  AuthorizationError,
  requireUser,
  type SessionUser,
} from "@/server-actions/auth/session";

/**
 * Access check for admin panel pages. Every page calls it before reading data: the layout renders in
 * parallel with the page, so its redirect does not keep the page's data out of the response body.
 * `cache` makes the layout and the page share one session read per request.
 */
export const requirePageUser = cache(async (): Promise<SessionUser> => {
  try {
    return await requireUser();
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    redirect(
      error.code === "UNAUTHORIZED"
        ? "/admin-auth/login"
        : "/admin-auth/unauthorized",
    );
  }
});
