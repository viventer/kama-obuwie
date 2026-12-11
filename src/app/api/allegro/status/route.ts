import { NextResponse } from "next/server";
import { getAllegroConnection } from "@/integrations/allegro/auth";
import { toErrorResponse } from "@/server/api-response";
import { guardRoute } from "@/server/auth/guards";

// The panel reads the status on the server. This route stays for the dev stack health check and E2E.
export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    return NextResponse.json(await getAllegroConnection());
  } catch (error) {
    return toErrorResponse(
      error,
      "allegro.status",
      "Błąd podczas sprawdzania statusu Allegro",
    );
  }
}
