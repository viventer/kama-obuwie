import { NextRequest, NextResponse } from "next/server";
import { getProposals } from "@/modules/ai/server/queries";
import { ProposalsQuerySchema } from "@/server/ai/schemas";
import { toErrorResponse } from "@/server/api-response";
import { guardRoute, requireUser } from "@/server/auth/guards";

/**
 * The state of AI fields, read every 2 s while one of them generates. A route and not a server action, like the state
 * of background actions (docs/architecture.md).
 */
export async function GET(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;
  try {
    const query = ProposalsQuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    if (!query.success) {
      return NextResponse.json(
        { message: "Nieprawidłowe zapytanie" },
        { status: 400 },
      );
    }
    const body = await getProposals(await requireUser(), query.data.keys);
    return NextResponse.json(body, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return toErrorResponse(
      error,
      "ai.read",
      "Nie udało się odczytać propozycji AI.",
    );
  }
}
