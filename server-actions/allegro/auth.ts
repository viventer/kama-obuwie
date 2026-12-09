"use server";

import axios, { isAxiosError } from "axios";
import { redis } from "@/upstash/redis";
import { adminDB } from "@/firebase/firebaseAdmin";
import { getSingleAllegroHeaders } from "./global";
import { requireUser } from "@/server-actions/auth/session";
import {
  allegroTokenState,
  invalidateAllegroTokenCacheInternal,
  type AllegroAccount,
  type AllegroTokens,
} from "./tokenCache";

const ALLEGRO_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_BASE_URL!;
const ALLEGRO_AUTH_KEY = "allegroAuthData";
const REFRESH_BUFFER = 60;

const ALLEGRO_ACCOUNTS = ["AL1", "AL2"] as const;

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

export async function invalidateAllegroTokenCache(): Promise<void> {
  await requireUser(["ADMIN"]);
  invalidateAllegroTokenCacheInternal();
}

async function persistAllegroAuthKeyOnce(): Promise<void> {
  if (didPersistAuthKey) {
    return;
  }
  await redis.persist(ALLEGRO_AUTH_KEY);
  didPersistAuthKey = true;
}

function getAccountCredentials(account: AllegroAccount) {
  const clientId =
    account === "AL1" ? process.env.AL1_CLIENT_ID : process.env.AL2_CLIENT_ID;
  const clientSecret =
    account === "AL1"
      ? process.env.AL1_CLIENT_SECRET
      : process.env.AL2_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

// Dev environments connect only AL1. An account without credentials gets an empty
// token, so its API calls fail with Allegro's 401 instead of breaking AL1.
function isAccountConfigured(account: AllegroAccount): boolean {
  return getAccountCredentials(account) !== null;
}

function readStoredAccount(
  data: FirebaseFirestore.DocumentData | undefined,
  account: AllegroAccount,
): StoredAccountTokens {
  const value: unknown = data?.[account];
  return value && typeof value === "object" ? (value as StoredAccountTokens) : {};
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

  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const basic = Buffer.from(
    `${credentials.clientId}:${credentials.clientSecret}`,
  ).toString("base64");

  const resp = await axios.post(
    `${ALLEGRO_BASE_URL}/auth/oauth/token?${params.toString()}`,
    null,
    {
      headers: {
        Authorization: `Basic ${basic}`,
        "User-Agent": process.env.ALLEGRO_USER_AGENT!,
      },
    },
  );

  const { access_token, refresh_token, expires_in } = resp.data as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
  return {
    accessToken: access_token,
    refreshToken: refresh_token,
    expiresAt: now + expires_in,
  };
}

// Admin SDK transactions lock the documents they read, so a second instance waits
// here until the first one commits and then sees the fresh access token.
//
// Firestore retries the callback when the commit is aborted (e.g. AL1 and AL2 are
// refreshed at the same time, both in this one document). Allegro has already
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
          return { accessToken: stored.accessToken, expiresAt: stored.expiresAt };
        }
        if (!stored.refreshToken) {
          throw new Error(`Brak refresh tokena Allegro dla konta ${account}`);
        }
        refreshed = await requestRefresh(account, stored.refreshToken, now);
      }

      transaction.set(tokensDocRef(), toStored(refreshed), { merge: true });
      return { accessToken: refreshed.accessToken, expiresAt: refreshed.expiresAt };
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

  const stored = readStoredAccount((await tokensDocRef().get()).data(), account);
  let token: AccessToken;
  if (isUsable(stored, now)) {
    token = { accessToken: stored.accessToken, expiresAt: stored.expiresAt };
  } else {
    try {
      token = await refreshInTransaction(account, now);
    } catch (error) {
      // Another instance may have consumed the refresh token between our read and
      // Allegro's response. Its result is in Firestore by now.
      const status = isAxiosError(error) ? error.response?.status : undefined;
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

export async function getAllegroClientAccessToken() {
  const clientId = process.env.ALLEGRO_CLIENT_ID!;
  const clientSecret = process.env.ALLEGRO_CLIENT_SECRET!;
  const tokenUrl = `${ALLEGRO_BASE_URL}/auth/oauth/token`;

  const resp = await axios.post(
    tokenUrl,
    new URLSearchParams({ grant_type: "client_credentials" }).toString(),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": process.env.ALLEGRO_USER_AGENT!,
      },
      auth: { username: clientId, password: clientSecret },
    },
  );

  return resp.data.access_token;
}

export async function getAllegroUserAccessTokens(): Promise<AllegroTokens> {
  const now = Math.floor(Date.now() / 1000);

  const cached = allegroTokenState.tokens;
  if (cached && now + REFRESH_BUFFER < cached.expiresAt) {
    return { AL1: cached.AL1, AL2: cached.AL2 };
  }

  const redisTokens =
    (await redis.hgetall<Record<string, string>>(ALLEGRO_AUTH_KEY)) ?? {};

  const result: AllegroTokens = { AL1: "", AL2: "" };
  const expiries: number[] = [];

  for (const account of ALLEGRO_ACCOUNTS) {
    if (!isAccountConfigured(account)) continue;
    const token = await getAccountAccessToken(account, now, redisTokens);
    result[account] = token.accessToken;
    expiries.push(token.expiresAt);
  }

  if (expiries.length === 0) {
    throw new Error("Żadne konto Allegro nie jest skonfigurowane");
  }

  allegroTokenState.tokens = {
    ...result,
    expiresAt: Math.min(...expiries),
  };

  return result;
}

export async function getAllegroUserAccessToken(
  account: AllegroAccount = "AL1",
): Promise<string> {
  if (!isAccountConfigured(account)) {
    throw new Error(`Konto Allegro ${account} nie jest skonfigurowane`);
  }
  const tokens = await getAllegroUserAccessTokens();
  return tokens[account];
}

export const getAllegroAccessTokensForBackgroundJob =
  getAllegroUserAccessTokens;

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string,
  account: string,
) {
  const tokenEndpoint = `${ALLEGRO_BASE_URL}/auth/oauth/token`;

  const url = new URL(tokenEndpoint);
  url.searchParams.set("grant_type", "authorization_code");
  url.searchParams.set("code", code);
  url.searchParams.set("redirect_uri", redirectUri);

  const clientId =
    account === "AL1" ? process.env.AL1_CLIENT_ID! : process.env.AL2_CLIENT_ID!;

  const clientSecret =
    account === "AL1"
      ? process.env.AL1_CLIENT_SECRET!
      : process.env.AL2_CLIENT_SECRET!;

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  const response = await axios.post(url.toString(), null, {
    headers: {
      Authorization: `Basic ${basic}`,
      "User-Agent": process.env.ALLEGRO_USER_AGENT!,
    },
  });

  return response.data as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };
}

export async function checkAccountInfo(
  accessToken: string,
  correctAccount: string,
): Promise<boolean> {
  const headers = getSingleAllegroHeaders(accessToken);

  try {
    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/me`,
      {
        headers,
      },
    );
    const login = response.data.login;
    if (correctAccount === "AL1") {
      return login === process.env.AL1_LOGIN;
    } else if (correctAccount === "AL2") {
      return login === process.env.AL2_LOGIN;
    } else {
      return false;
    }
  } catch (err) {
    console.log("Błąd podczas sprawdzania informacji o koncie Allegro:", err);
    return false;
  }
}
