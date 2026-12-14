import "server-only";

import { redirect } from "next/navigation";
import { toErrorResponse } from "@/server/api-response";
import { getActor } from "@/server/auth/actor";
import {
  type Actor,
  authorize,
  type Permission,
} from "@/server/auth/permissions";
import { AppError } from "@/server/errors";

/** For server actions and services. Throws AppError, never redirects. */
export async function requireUser(
  permission: Permission = "panel.access",
): Promise<Actor> {
  const actor = await getActor();
  authorize(actor, permission);
  return actor;
}

/** For route handlers: a 401 or 403 response, or null when the request may go on. */
export async function guardRoute(
  permission?: Permission,
): Promise<Response | null> {
  try {
    await requireUser(permission);
    return null;
  } catch (error) {
    return toErrorResponse(error, "auth.guardRoute", "Błąd weryfikacji sesji");
  }
}

/**
 * For admin panel pages. Every page calls it before reading data: the layout renders in parallel with the page, so its
 * redirect does not keep the page's data out of the response body.
 */
export async function requirePageUser(permission?: Permission): Promise<Actor> {
  try {
    return await requireUser(permission);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    redirect(
      error.code === "UNAUTHORIZED"
        ? "/admin-auth/login"
        : "/admin-auth/unauthorized",
    );
  }
}
