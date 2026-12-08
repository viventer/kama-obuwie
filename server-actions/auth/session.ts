import "server-only";

import { adminAuth } from "@/firebase/firebaseAdmin";
import { refreshFirebaseIdToken } from "@/lib/firebaseTokenRefresh";
import { apiErrorResponse } from "@/server-actions/helpers";
import { redis } from "@/upstash/redis";
import { cookies } from "next/headers";

export type SessionUser = { userId: string; role: string };

export type AuthorizationErrorCode = "UNAUTHORIZED" | "FORBIDDEN";

export class AuthorizationError extends Error {
  code: AuthorizationErrorCode;

  constructor(code: AuthorizationErrorCode, message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

const DEFAULT_ROLES = ["ADMIN", "VERIFIED"];

/**
 * Waliduje sesję (Redis + token Firebase, z odświeżaniem). Bez redirectów.
 * Zwraca null gdy brak ważnej sesji.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sessionId")?.value;
  if (!sessionId) return null;

  const key = `session:${sessionId}`;
  const sess = await redis.hgetall(key);

  // Sprawdź czy sesja istnieje i ma wszystkie wymagane dane
  if (!sess || !sess.firebaseIdToken || !sess.role) {
    await redis.del(key);
    return null;
  }

  // Zweryfikuj token Firebase
  try {
    await adminAuth.verifyIdToken(sess.firebaseIdToken as string, true);
  } catch (error) {
    console.error("Token verification failed:", error);

    const refreshToken = (sess.refreshToken as string) || "";
    if (!refreshToken) {
      await redis.del(key);
      return null;
    }

    try {
      const refreshed = await refreshFirebaseIdToken(refreshToken);

      await redis.hset(key, {
        firebaseIdToken: refreshed.id_token,
        refreshToken: refreshed.refresh_token,
      });

      await adminAuth.verifyIdToken(refreshed.id_token, true);
    } catch (refreshError) {
      console.error("Server-side token refresh failed:", refreshError);
      await redis.del(key);
      return null;
    }
  }

  return {
    userId: ((sess.userId as string | undefined) ?? "") as string,
    role: sess.role as string,
  };
}

/**
 * Wymaga zalogowanego użytkownika z jedną z ról. Rzuca AuthorizationError
 * (bez redirectu) - do użycia w server actions.
 */
export async function requireUser(
  roles: string[] = DEFAULT_ROLES,
): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthorizationError("UNAUTHORIZED", "Brak ważnej sesji");
  }
  if (roles.length > 0 && !roles.includes(user.role)) {
    throw new AuthorizationError("FORBIDDEN", "Brak uprawnień");
  }
  return user;
}

/**
 * Guard dla route handlerów. Zwraca Response 401/403 albo null gdy OK.
 */
export async function guardRoute(
  roles: string[] = DEFAULT_ROLES,
): Promise<Response | null> {
  try {
    await requireUser(roles);
    return null;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return apiErrorResponse(
        error.message,
        error.code === "UNAUTHORIZED" ? 401 : 403,
      );
    }
    console.error("guardRoute error:", error);
    return apiErrorResponse("Błąd weryfikacji sesji", 500);
  }
}
