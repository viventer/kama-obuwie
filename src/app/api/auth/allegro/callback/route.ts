import { NextResponse } from "next/server";
import { adminDB } from "@/firebase/firebaseAdmin";
import { publicEnv } from "@/lib/public-env";
import {
  checkAccountInfo,
  exchangeCodeForTokens,
} from "@/server-actions/allegro/auth";
import { invalidateAllegroTokenCacheInternal } from "@/server-actions/allegro/tokenCache";
import { redis } from "@/upstash/redis";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const encodedState = searchParams.get("state"); // tu trafia Twój sessionId
  const account = searchParams.get("account");
  const state = encodedState ? decodeURIComponent(encodedState) : null;

  if (!code || !state || !account) {
    return NextResponse.json(
      { error: "Brak code, state lub account" },
      { status: 400 },
    );
  }

  if (account !== "AL1") {
    return NextResponse.json(
      { error: "Można podłączyć tylko konto Allegro AL1" },
      { status: 400 },
    );
  }

  const key = `session:${state}`;

  // 1) Pobranie sesji z Redis jako hash
  const sessionHash = await redis.hgetall(key);
  if (!sessionHash || !sessionHash.userId || !sessionHash.firebaseIdToken) {
    return NextResponse.json(
      { error: "Nieznana lub niekompletna sesja" },
      { status: 401 },
    );
  }
  const userId = sessionHash.userId as string;

  try {
    // 2) Wymiana kodu na tokeny w Allegro
    const { access_token, refresh_token, expires_in } =
      await exchangeCodeForTokens(
        code,
        `${publicEnv.baseUrl}/api/auth/allegro/callback?account=${account}`,
      );

    const isCorrectAccount = await checkAccountInfo(access_token);

    if (!isCorrectAccount) {
      return NextResponse.redirect(
        `${publicEnv.baseUrl}/admin-auth/allegro-connect?error=incorrect_account`,
      );
    }

    // 3) Aktualizacja sesji w Redis (dodanie tokenu Allegro)
    const expiryTs = Math.floor(Date.now() / 1000) + expires_in;

    await redis.hset("allegroAuthData", {
      [`${account}AccessToken`]: access_token,
      [`${account}TokenExpiry`]: expiryTs.toString(),
    });
    await redis.persist("allegroAuthData");
    invalidateAllegroTokenCacheInternal();

    // 4) Zapis refreshToken w Firestore
    await adminDB
      .collection("allegroAuthData")
      .doc("tokens")
      .set(
        {
          [account]: {
            refreshToken: refresh_token,
            accessToken: access_token,
            expiresAt: expiryTs,
          },
        },
        { merge: true },
      );

    // 5) Przekierowanie z powrotem do panelu
    const returnUrl = `${publicEnv.baseUrl}/admin-panel`;
    return NextResponse.redirect(returnUrl);
  } catch (error) {
    console.error("Allegro exchange error:", error);
    return NextResponse.json(
      { error: "Błąd podczas wymiany tokenów Allegro" },
      { status: 502 },
    );
  }
}
