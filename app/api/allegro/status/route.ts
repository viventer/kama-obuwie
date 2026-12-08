import { redis } from "@/upstash/redis";
import { NextResponse } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const allegroTokens = await redis.hgetall("allegroAuthData");

    return NextResponse.json({
      AL1: Boolean(allegroTokens?.AL1AccessToken),
      AL2: Boolean(allegroTokens?.AL2AccessToken),
    });
  } catch (error) {
    console.error("Error checking Allegro status:", error);
    return NextResponse.json(
      { error: "Błąd podczas sprawdzania statusu Allegro" },
      { status: 500 }
    );
  }
}
