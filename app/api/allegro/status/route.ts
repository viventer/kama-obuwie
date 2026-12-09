import { redis } from "@/upstash/redis";
import { NextResponse } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const allegroTokens = await redis.hgetall("allegroAuthData");

    // Środowiska dev łączą tylko AL1 (brak danych aplikacji AL2). Konto bez
    // danych aplikacji nie może zostać podłączone, więc nie blokuje panelu.
    const configured = {
      AL1: Boolean(process.env.AL1_CLIENT_ID && process.env.AL1_CLIENT_SECRET),
      AL2: Boolean(process.env.AL2_CLIENT_ID && process.env.AL2_CLIENT_SECRET),
    };

    return NextResponse.json({
      AL1: !configured.AL1 || Boolean(allegroTokens?.AL1AccessToken),
      AL2: !configured.AL2 || Boolean(allegroTokens?.AL2AccessToken),
      configured,
    });
  } catch (error) {
    console.error("Error checking Allegro status:", error);
    return NextResponse.json(
      { error: "Błąd podczas sprawdzania statusu Allegro" },
      { status: 500 }
    );
  }
}
