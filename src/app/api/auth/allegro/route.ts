import { NextRequest, NextResponse } from "next/server";
import { publicEnv } from "@/lib/public-env";
import { guardRoute } from "@/server/auth/guards";
import { getAllegroEnv } from "@/server/env";

export async function GET(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const account = request.nextUrl.searchParams.get("account");

  if (account !== "AL1") {
    return NextResponse.json(
      { error: "Można podłączyć tylko konto Allegro AL1" },
      { status: 400 },
    );
  }

  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/sessionId=([^;]+)/);
  const sessionId = match ? match[1] : null;

  if (!sessionId) {
    return NextResponse.json({ error: "Brak sesji" }, { status: 401 });
  }

  const clientId = getAllegroEnv().AL1_CLIENT_ID;
  const redirectUri = `${publicEnv.baseUrl}/api/auth/allegro/callback?account=${account}`;
  const state = encodeURIComponent(sessionId);

  const authUrl =
    `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_BASE_URL}/auth/oauth/authorize` +
    `?response_type=code` +
    `&client_id=${clientId}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${state}`;

  return NextResponse.redirect(authUrl);
}
