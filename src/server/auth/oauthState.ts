import "server-only";

import { randomBytes } from "node:crypto";
import { redis } from "@/server/redis";

const TTL_SECONDS = 10 * 60;
const stateKey = (state: string) => `allegroOAuthState:${state}`;

/**
 * A one-time value for the OAuth redirect. Redis binds it to the session: the session cookie is SameSite=Strict, so the
 * browser does not send it when Allegro redirects back to the callback.
 */
export async function createOAuthState(sessionId: string): Promise<string> {
  const state = randomBytes(32).toString("base64url");
  await redis.set(stateKey(state), sessionId, { ex: TTL_SECONDS });
  return state;
}

/** Uses the state up. False when it is unknown, expired or used, or when its session has ended. */
export async function consumeOAuthState(state: string): Promise<boolean> {
  const sessionId = await redis.getdel<string>(stateKey(state));
  if (!sessionId) return false;
  return (await redis.hexists(`session:${sessionId}`, "userId")) === 1;
}
