import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/public-env";
import { redis } from "@/server/redis";

const COOKIE = "returnSession";
const SESSION_S = 60 * 60;

/** What a guest proved. `orderIds` are the only orders the form may show or return. */
export type ReturnSession = { email: string; orderIds: string[] };

/** Redis holds only this, so reading it does not let anyone in. Also for the token of the e-mail link. */
export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const sessionKey = (token: string) => `returns:session:${hashToken(token)}`;

/** Lets this browser into the form for an hour. Replaces an older session. Only in a route handler. */
export async function openSession(session: ReturnSession): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await redis.set(sessionKey(token), session, { ex: SESSION_S });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: publicEnv.nodeEnv === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_S,
  });
}

/** Null when the guest has not proved anything or the hour has passed. */
export async function readSession(): Promise<ReturnSession | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? redis.get<ReturnSession>(sessionKey(token)) : null;
}
