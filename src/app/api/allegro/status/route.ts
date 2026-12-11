import { NextResponse } from "next/server";
import { getAl1Credentials } from "@/server/env";
import { guardRoute } from "@/server-actions/auth/session";
import { redis } from "@/upstash/redis";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const allegroTokens = await redis.hgetall("allegroAuthData");

    // Konto bez danych aplikacji nie może zostać podłączone, więc nie blokuje panelu.
    const configured = {
      AL1: getAl1Credentials() !== null,
    };

    return NextResponse.json({
      AL1: !configured.AL1 || Boolean(allegroTokens?.AL1AccessToken),
      configured,
    });
  } catch (error) {
    console.error("Error checking Allegro status:", error);
    return NextResponse.json(
      { error: "Błąd podczas sprawdzania statusu Allegro" },
      { status: 500 },
    );
  }
}
