import { NextRequest, NextResponse } from "next/server";
import { ActionsQuerySchema } from "@/modules/background-actions/schemas";
import { getBackgroundActions } from "@/modules/background-actions/server/queries";
import { toErrorResponse } from "@/server/api-response";
import { guardRoute, requireUser } from "@/server/auth/guards";

/**
 * The state of background actions for the panel, read by polling. A route and not a server action: the browser runs
 * server actions one at a time, so a slow poll would hold up the clicks of the user (docs/architecture.md).
 */
export async function GET(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;
  try {
    const query = ActionsQuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    if (!query.success) {
      return NextResponse.json(
        { message: "Nieprawidłowe zapytanie" },
        { status: 400 },
      );
    }
    const body = await getBackgroundActions(await requireUser(), query.data);
    return NextResponse.json(body, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return toErrorResponse(
      error,
      "backgroundActions.read",
      "Nie udało się odczytać stanu akcji.",
    );
  }
}
