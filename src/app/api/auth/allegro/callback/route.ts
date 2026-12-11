import { NextRequest, NextResponse } from "next/server";
import {
  checkAccountInfo,
  exchangeCodeForTokens,
  saveUserTokens,
} from "@/integrations/allegro/auth";
import { publicEnv } from "@/lib/public-env";
import { consumeOAuthState } from "@/server/auth/oauthState";
import { logError } from "@/server/errors";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const account = searchParams.get("account");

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
  if (!(await consumeOAuthState(state))) {
    return NextResponse.json(
      {
        error:
          "Łączenie konta wygasło lub zostało już użyte. Zacznij od nowa w panelu.",
      },
      { status: 401 },
    );
  }

  try {
    const tokens = await exchangeCodeForTokens(
      code,
      `${publicEnv.baseUrl}/api/auth/allegro/callback?account=${account}`,
    );
    if (!(await checkAccountInfo(tokens.access_token))) {
      return NextResponse.redirect(
        `${publicEnv.baseUrl}/admin-auth/allegro-connect?error=incorrect_account`,
      );
    }
    await saveUserTokens(account, tokens);
    return NextResponse.redirect(`${publicEnv.baseUrl}/admin-panel`);
  } catch (error) {
    logError("allegro.connect", error);
    return NextResponse.json(
      { error: "Błąd podczas wymiany tokenów Allegro" },
      { status: 502 },
    );
  }
}
