import { NextResponse } from "next/server";
import { getAllegroConnection } from "@/integrations/allegro/auth";
import { guardRoute } from "@/server/auth/guards";
import { logError } from "@/server/errors";

// The panel reads the status on the server. This route stays for the dev stack health check and E2E.
export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    return NextResponse.json(await getAllegroConnection());
  } catch (error) {
    logError("allegro.status", error);
    return NextResponse.json(
      { error: "Błąd podczas sprawdzania statusu Allegro" },
      { status: 500 },
    );
  }
}
