import { GET as callbackRoute } from "@/app/api/auth/allegro/callback/route";
import { GET as connectRoute } from "@/app/api/auth/allegro/route";
import {
  getAllegroUserAccessToken,
  getAllegroUserAccessTokens,
} from "@/integrations/allegro/auth";
import {
  type AllegroAccount,
  invalidateAllegroTokenCacheInternal,
} from "@/integrations/allegro/tokenCache";
import { adminDB } from "@/server/firebase";
import { testRedis } from "../support/redis";
import { callRoute, type RouteResult } from "../support/route";
import type { TestSession } from "../support/session";
import {
  type AllegroOAuthFake,
  startAllegroOAuthFake,
} from "./allegroOAuthFake";

const LOGIN = "fixture-store";

/** Points the app at a local Allegro. The int env forbids real Allegro keys, so the values are fixtures. */
export async function startAllegro(): Promise<AllegroOAuthFake> {
  const fake = await startAllegroOAuthFake(LOGIN);
  Object.assign(process.env, {
    NEXT_PUBLIC_ALLEGRO_BASE_URL: fake.url,
    NEXT_PUBLIC_ALLEGRO_API_BASE_URL: fake.url,
    ALLEGRO_CLIENT_ID: "fixture",
    ALLEGRO_CLIENT_SECRET: "fixture",
    ALLEGRO_USER_AGENT: "fixture",
    AL1_CLIENT_ID: "fixture",
    AL1_CLIENT_SECRET: "fixture",
    AL1_LOGIN: LOGIN,
    RESPONSIBLE_PERSON_NAME: "fixture",
  });
  return fake;
}

/** Opens "connect the account" in the panel and returns the state sent to Allegro. */
export async function startConnecting(session: TestSession): Promise<string> {
  const result = await callRoute(connectRoute, {
    method: "GET",
    path: "/api/auth/allegro?account=AL1",
    cookies: session.cookies,
  });
  const target = new URL(result.response.headers.get("location") ?? "");
  return target.searchParams.get("state") ?? "";
}

/** Allegro redirecting back: the browser does not send the SameSite=Strict session cookie. */
export function returnFromAllegro(state: string): Promise<RouteResult> {
  return callRoute(callbackRoute, {
    method: "GET",
    path: `/api/auth/allegro/callback?account=AL1&code=code&state=${encodeURIComponent(state)}`,
  });
}

const tokensDoc = () => adminDB.collection("allegroAuthData").doc("tokens");

/** Firestore becomes the only place with the tokens, as in a new instance with an empty Redis. */
export async function clearTokenCaches(): Promise<void> {
  await testRedis().del("allegroAuthData");
  invalidateAllegroTokenCacheInternal();
}

export async function storeExpiredToken(refreshToken: string): Promise<void> {
  await clearTokenCaches();
  await tokensDoc().set({
    AL1: { accessToken: "expired", refreshToken, expiresAt: 1 },
  });
}

export async function storedTokens(): Promise<
  Record<string, unknown> | undefined
> {
  return (await tokensDoc().get()).data()?.AL1;
}

export const readAccessToken = async (): Promise<string> =>
  (await getAllegroUserAccessTokens()).AL1;

export const readAccessTokenOf = (account: string): Promise<string> =>
  getAllegroUserAccessToken(account as AllegroAccount);
