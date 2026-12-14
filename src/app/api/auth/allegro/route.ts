import { NextRequest, NextResponse } from "next/server";
import { publicEnv } from "@/lib/public-env";
import { guardRoute } from "@/server/auth/guards";
import { createOAuthState } from "@/server/auth/oauthState";
import { getAllegroEnv } from "@/server/env";

export async function GET(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const account = request.nextUrl.searchParams.get("account");
  if (account !== "AL1") {
    return NextResponse.json(
      { message: "Można podłączyć tylko konto Allegro AL1" },
      { status: 400 },
    );
  }

  const sessionId = request.cookies.get("sessionId")?.value;
  if (!sessionId) {
    return NextResponse.json({ message: "Brak sesji" }, { status: 401 });
  }

  const { AL1_CLIENT_ID, NEXT_PUBLIC_ALLEGRO_BASE_URL } = getAllegroEnv();
  const query = new URLSearchParams({
    response_type: "code",
    client_id: AL1_CLIENT_ID,
    redirect_uri: `${publicEnv.baseUrl}/api/auth/allegro/callback?account=${account}`,
    state: await createOAuthState(sessionId),
  });
  return NextResponse.redirect(
    `${NEXT_PUBLIC_ALLEGRO_BASE_URL}/auth/oauth/authorize?${query}`,
  );
}
