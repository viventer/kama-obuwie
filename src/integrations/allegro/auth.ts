import "server-only";

import { z } from "zod";
import { getAl1Credentials, getAllegroEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { redis } from "@/server/redis";
import { getSingleAllegroHeaders } from "./global";
import {
  type AllegroAccount,
  type AllegroTokens,
  allegroTokenState,
  invalidateAllegroTokenCacheInternal,
} from "./tokenCache";

const ALLEGRO_AUTH_KEY = "allegroAuthData";
const REFRESH_BUFFER = 60;

// allegroAuthData/tokens is the source of truth shared by every instance and every
// dev environment. Each refresh consumes the stored refresh token, so the refresh
// runs in a transaction and the resulting access token is stored next to it.
// Other instances reuse that access token instead of refreshing on their own.
type StoredAccountTokens = {
  refreshToken?: string;
  accessToken?: string;
  expiresAt?: number;
};

type AccessToken = { accessToken: string; expiresAt: number };

let didPersistAuthKey = false;

const tokensDocRef = () => adminDB.collection("allegroAuthData").doc("tokens");

const AccessTokenResponse = z.object({ access_token: z.string().min(1) });
const UserTokenResponse = AccessTokenResponse.extend({
  refresh_token: z.string().min(1),
  expires_in: z.number(),
});
export type AllegroUserTokenResponse = z.infer<typeof UserTokenResponse>;

/** A refused token request. It names the OAuth error code only: Allegro's `error_description` can quote the token. */
class AllegroTokenError extends AppError {
  /** 0 when Allegro did not answer. */
  status: number;

  constructor(status: number, oauthCode?: string) {
    super(
      "EXTERNAL",
      `Błąd autoryzacji Allegro (${oauthCode ?? (status || "brak odpowiedzi")}). Sprawdź połączenie z Allegro.`,
    );
    this.name = "AllegroTokenError";
    this.status = status;
  }
}

/**
 * Calls the OAuth token endpoint. There is no timeout on purpose: the refresh token is single use, so giving up on a
 * slow answer could lose the new one. The URL can hold a token, so the fetch error is not passed on.
 */
async function requestToken(
  credentials: { clientId: string; clientSecret: string },
  request: { query?: URLSearchParams; form?: URLSearchParams },
): Promise<unknown> {
  const { NEXT_PUBLIC_ALLEGRO_BASE_URL, ALLEGRO_USER_AGENT } = getAllegroEnv();
  const basic = Buffer.from(
    `${credentials.clientId}:${credentials.clientSecret}`,
  ).toString("base64");

  let response: Response;
  try {
    response = await fetch(
      `${NEXT_PUBLIC_ALLEGRO_BASE_URL}/auth/oauth/token${request.query ? `?${request.query}` : ""}`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "User-Agent": ALLEGRO_USER_AGENT,
          ...(request.form && {
            "Content-Type": "application/x-www-form-urlencoded",
          }),
        },
        body: request.form?.toString(),
        cache: "no-store",
      },
    );
  } catch {
    throw new AllegroTokenError(0);
  }

  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body;
  const code =
    body && typeof body === "object" && "error" in body ? body.error : null;
  throw new AllegroTokenError(
    response.status,
    typeof code === "string" ? code : undefined,
  );
}

async function persistAllegroAuthKeyOnce(): Promise<void> {
  if (didPersistAuthKey) {
    return;
  }
  await redis.persist(ALLEGRO_AUTH_KEY);
  didPersistAuthKey = true;
}

// The account is checked at runtime too: old documents still hold "AL2".
function getAccountCredentials(account: AllegroAccount) {
  return account === "AL1" ? getAl1Credentials() : null;
}

function isAccountConfigured(account: AllegroAccount): boolean {
  return getAccountCredentials(account) !== null;
}

function readStoredAccount(
  data: FirebaseFirestore.DocumentData | undefined,
  account: AllegroAccount,
): StoredAccountTokens {
  const value: unknown = data?.[account];
  return value && typeof value === "object"
    ? (value as StoredAccountTokens)
    : {};
}

function isUsable(
  stored: StoredAccountTokens,
  now: number,
): stored is StoredAccountTokens & AccessToken {
  return (
    typeof stored.accessToken === "string" &&
    typeof stored.expiresAt === "number" &&
    now + REFRESH_BUFFER < stored.expiresAt
  );
}

async function cacheInRedis(account: AllegroAccount, token: AccessToken) {
  await redis.hset(ALLEGRO_AUTH_KEY, {
    [`${account}AccessToken`]: token.accessToken,
    [`${account}TokenExpiry`]: token.expiresAt.toString(),
  });
  await persistAllegroAuthKeyOnce();
}

async function requestRefresh(
  account: AllegroAccount,
  refreshToken: string,
  now: number,
): Promise<AccessToken & { refreshToken: string }> {
  const credentials = getAccountCredentials(account);
  if (!credentials) {
    throw new Error(`Brak danych aplikacji Allegro dla konta ${account}`);
  }

  const tokens = UserTokenResponse.parse(
    await requestToken(credentials, {
      query: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    }),
  );
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: now + tokens.expires_in,
  };
}

// Admin SDK transactions lock the documents they read, so a second instance waits
// here until the first one commits and then sees the fresh access token.
//
// Firestore retries the callback when the commit is aborted (e.g. two instances
// refresh at the same time and write this one document). Allegro has already
// consumed the old refresh token by then, so a retry must save the tokens it got
// instead of refreshing again, and they are saved outside the transaction if it
// fails for good. Losing them would disconnect the account until re-authorization.
async function refreshInTransaction(
  account: AllegroAccount,
  now: number,
): Promise<AccessToken> {
  let refreshed: (AccessToken & { refreshToken: string }) | null = null;
  const toStored = (tokens: AccessToken & { refreshToken: string }) => ({
    [account]: {
      refreshToken: tokens.refreshToken,
      accessToken: tokens.accessToken,
      expiresAt: tokens.expiresAt,
    },
  });

  try {
    return await adminDB.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(tokensDocRef());
      const stored = readStoredAccount(snapshot.data(), account);

      if (!refreshed) {
        if (isUsable(stored, now)) {
          return {
            accessToken: stored.accessToken,
            expiresAt: stored.expiresAt,
          };
        }
        if (!stored.refreshToken) {
          throw new Error(`Brak refresh tokena Allegro dla konta ${account}`);
        }
        refreshed = await requestRefresh(account, stored.refreshToken, now);
      }

      transaction.set(tokensDocRef(), toStored(refreshed), { merge: true });
      return {
        accessToken: refreshed.accessToken,
        expiresAt: refreshed.expiresAt,
      };
    });
  } catch (error) {
    if (!refreshed) throw error;
    const tokens: AccessToken & { refreshToken: string } = refreshed;
    await tokensDocRef().set(toStored(tokens), { merge: true });
    return { accessToken: tokens.accessToken, expiresAt: tokens.expiresAt };
  }
}

async function getAccountAccessToken(
  account: AllegroAccount,
  now: number,
  redisTokens: Record<string, string>,
): Promise<AccessToken> {
  const redisToken = redisTokens[`${account}AccessToken`];
  const redisExpiry = parseInt(redisTokens[`${account}TokenExpiry`] || "0", 10);
  if (redisToken && now + REFRESH_BUFFER < redisExpiry) {
    return { accessToken: redisToken, expiresAt: redisExpiry };
  }

  const stored = readStoredAccount(
    (await tokensDocRef().get()).data(),
    account,
  );
  let token: AccessToken;
  if (isUsable(stored, now)) {
    token = { accessToken: stored.accessToken, expiresAt: stored.expiresAt };
  } else {
    try {
      token = await refreshInTransaction(account, now);
    } catch (error) {
      // Another instance may have consumed the refresh token between our read and
      // Allegro's response. Its result is in Firestore by now.
      const status =
        error instanceof AllegroTokenError ? error.status : undefined;
      if (status !== 400 && status !== 401) throw error;
      const latest = readStoredAccount(
        (await tokensDocRef().get()).data(),
        account,
      );
      if (!isUsable(latest, now)) throw error;
      token = { accessToken: latest.accessToken, expiresAt: latest.expiresAt };
    }
  }

  await cacheInRedis(account, token);
  return token;
}

export async function getAllegroClientAccessToken(): Promise<string> {
  const { ALLEGRO_CLIENT_ID: clientId, ALLEGRO_CLIENT_SECRET: clientSecret } =
    getAllegroEnv();
  const token = await requestToken(
    { clientId, clientSecret },
    { form: new URLSearchParams({ grant_type: "client_credentials" }) },
  );
  return AccessTokenResponse.parse(token).access_token;
}

export async function getAllegroUserAccessTokens(): Promise<AllegroTokens> {
  const now = Math.floor(Date.now() / 1000);

  const cached = allegroTokenState.tokens;
  if (cached && now + REFRESH_BUFFER < cached.expiresAt) {
    return { AL1: cached.AL1 };
  }

  const redisTokens =
    (await redis.hgetall<Record<string, string>>(ALLEGRO_AUTH_KEY)) ?? {};

  if (!isAccountConfigured("AL1")) {
    throw new Error("Konto Allegro AL1 nie jest skonfigurowane");
  }

  const token = await getAccountAccessToken("AL1", now, redisTokens);
  const result: AllegroTokens = { AL1: token.accessToken };

  allegroTokenState.tokens = {
    ...result,
    expiresAt: token.expiresAt,
  };

  return result;
}

export async function getAllegroUserAccessToken(
  account: AllegroAccount = "AL1",
): Promise<string> {
  if (!isAccountConfigured(account)) {
    throw new AppError(
      "INVALID",
      `Konto Allegro ${account} nie jest skonfigurowane`,
    );
  }
  const tokens = await getAllegroUserAccessTokens();
  return tokens[account];
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string,
): Promise<AllegroUserTokenResponse> {
  const { AL1_CLIENT_ID: clientId, AL1_CLIENT_SECRET: clientSecret } =
    getAllegroEnv();
  return UserTokenResponse.parse(
    await requestToken(
      { clientId, clientSecret },
      {
        query: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
        }),
      },
    ),
  );
}

/** Stores the tokens of a newly connected account. */
export async function saveUserTokens(
  account: AllegroAccount,
  tokens: AllegroUserTokenResponse,
): Promise<void> {
  const token: AccessToken = {
    accessToken: tokens.access_token,
    expiresAt: Math.floor(Date.now() / 1000) + tokens.expires_in,
  };
  await tokensDocRef().set(
    { [account]: { refreshToken: tokens.refresh_token, ...token } },
    { merge: true },
  );
  await cacheInRedis(account, token);
  invalidateAllegroTokenCacheInternal();
}

/** Whether the token belongs to the store's Allegro account. */
export async function checkAccountInfo(accessToken: string): Promise<boolean> {
  const { NEXT_PUBLIC_ALLEGRO_API_BASE_URL, AL1_LOGIN } = getAllegroEnv();
  const response = await fetch(`${NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/me`, {
    headers: getSingleAllegroHeaders(accessToken),
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) {
    console.error(`allegro.me HTTP ${response?.status ?? "no answer"}`);
    return false;
  }
  const account: unknown = await response.json().catch(() => null);
  return z.object({ login: z.literal(AL1_LOGIN) }).safeParse(account).success;
}

/**
 * Whether the account is connected. Firestore decides, because Redis is only a cache and starts empty in a fresh
 * environment. An account without application credentials cannot be connected, so it does not block the panel.
 */
export async function getAllegroConnection(): Promise<{
  AL1: boolean;
  configured: { AL1: boolean };
}> {
  if (!isAccountConfigured("AL1")) {
    return { AL1: true, configured: { AL1: false } };
  }
  const stored = readStoredAccount((await tokensDocRef().get()).data(), "AL1");
  const now = Math.floor(Date.now() / 1000);
  return {
    AL1: Boolean(stored.refreshToken) || isUsable(stored, now),
    configured: { AL1: true },
  };
}
