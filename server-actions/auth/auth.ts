"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server-actions/auth/session";
import { redis } from "@/upstash/redis";

export type AuthorizationError = {
  code: "UNAUTHORIZED" | "FORBIDDEN";
  message: string;
};

export async function verifyUser(roles?: string[]) {
  const user = await getSessionUser();
  if (!user) return false;

  // Sprawdź uprawnienia ról jeśli są wymagane
  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    redirect("/admin-auth/unauthorized");
  }

  return true;
}

/**
 * Pobiera userId aktualnie zalogowanego użytkownika
 */
export async function getCurrentUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("sessionId")?.value;
  if (!sessionId) return null;

  const key = `session:${sessionId}`;
  const sess = await redis.hgetall(key);

  return (sess?.userId as string) || null;
}
